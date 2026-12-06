/**
 * Cosmetics catalogue: hero skins (baked hand-drawn atlases, see
 * tools/pix/skins) and legendary augment skins (alternate versions of the
 * legendary cinematics). Cosmetics never change stats.
 *
 * Effect colours follow the skin: every effect a skinned unit spawns is hue
 * rotated toward `fx.hue` (see src/view/fx/skinned.ts), so a Bluefire Sol
 * throws blue fire and an Obsidian Garrick slashes in crimson.
 */
import { HEROES, type HeroId } from './heroes';

export type Rarity = 'rare' | 'epic' | 'legendary';

export const RARITY: Record<Rarity, { name: string; color: string; color2: string; glow: string; rank: number }> = {
  rare: { name: 'Rare', color: '#4fa8ff', color2: '#1d4fa0', glow: '#8fd0ff', rank: 1 },
  epic: { name: 'Epic', color: '#c46bff', color2: '#5a1aa0', glow: '#e4b4ff', rank: 2 },
  legendary: { name: 'Legendary', color: '#ffb43a', color2: '#c2501a', glow: '#fff0a8', rank: 3 },
};

export interface FxTheme {
  /** target hue (deg) the hero's effects rotate toward; null keeps their hue */
  hue: number | null;
  /** saturation multiplier */
  sat: number;
}

export interface HeroSkin {
  /** `<hero>@<skin>`: also the atlas file name */
  id: string;
  kind: 'hero';
  hero: HeroId;
  name: string;
  rarity: Rarity;
  /** one-line flavour */
  line: string;
  /** UI accent colours */
  color: string;
  color2: string;
  fx: FxTheme;
}

export interface AugSkin {
  /** `<augmentId>@<skin>` */
  id: string;
  kind: 'aug';
  aug: string;
  name: string;
  rarity: Rarity;
  line: string;
  color: string;
  color2: string;
  /** hue rotation (deg) applied to the whole cinematic, and saturation */
  rot: number;
  /** recolour as a duotone toward hue `rot` (degrees) instead of rotating hues */
  mono?: boolean;
  sat: number;
  /** cinematic title typed in the rune face */
  title: string;
  /** ambient particles drifting over the battlefield during the cutscene */
  garnish: { kind: 'ember' | 'petal' | 'star' | 'glow' | 'spark'; colors: string[]; rise: number };
}

export type Cosmetic = HeroSkin | AugSkin;

const hs = (hero: HeroId, skin: string, name: string, rarity: Rarity, color: string, color2: string, fx: FxTheme, line: string): HeroSkin =>
  ({ id: `${hero}@${skin}`, kind: 'hero', hero, name, rarity, color, color2, fx, line });

/**
 * Hero skins are parked while the roster is rebuilt (2026-12-06: the 25 old heroes were retired).
 * New skins are drawn over the new heroes' painter bodies before they return to the store.
 */
export const HERO_SKINS: HeroSkin[] = [];
void hs;

const as = (aug: string, skin: string, name: string, title: string, color: string, color2: string, rot: number, sat: number, garnish: AugSkin['garnish'], line: string, mono = false): AugSkin =>
  ({ id: `${aug}@${skin}`, kind: 'aug', aug, name, rarity: 'legendary', title, color, color2, rot, sat, garnish, line, ...(mono ? { mono } : {}) });

export const AUG_SKINS: AugSkin[] = [
  as('heavensVerdict', 'infernal', 'Infernal Verdict', 'INFERNAL VERDICT', '#ff3a2a', '#5a0a08', -55, 1.15, { kind: 'ember', colors: ['#ffd27a', '#ff6a1a', '#a01a08'], rise: 1 }, 'The sky judges. Hell carries out the sentence.'),
  as('dragonCovenant', 'jade', 'Jade Covenant', 'JADE COVENANT', '#2affa0', '#0a4a30', 130, 1.05, { kind: 'glow', colors: ['#d8ffe8', '#2affa0', '#0a6a3a'], rise: 0.6 }, 'An older dragon answers the oath.'),
  as('blackSun', 'bloodmoon', 'Blood Moon Eclipse', 'ECLIPSE OF THE BLOOD MOON', '#ff2a3a', '#2a0408', 95, 1.2, { kind: 'ember', colors: ['#ff9a8a', '#ff2a3a', '#4a0408'], rise: -0.5 }, 'The moon bleeds over the battlefield.'),
  as('myriadEdge', 'sakura', 'Sakura Tempest', 'SAKURA BLADE TEMPEST', '#ff7ab0', '#7a1a4a', 145, 0.95, { kind: 'petal', colors: ['#ffe0ec', '#ff7ab0', '#a03a6a'], rise: -0.4 }, 'A thousand blades, a thousand blossoms.'),
  as('starfall', 'golden', 'Golden Requiem', 'REQUIEM OF GOLDEN STARS', '#ffd45a', '#6a3a10', 42, 0.85, { kind: 'star', colors: ['#ffffff', '#ffe88a', '#c88a1a'], rise: -0.8 }, 'Every falling star is a gold coin from heaven.', true),
  as('phoenix', 'azure', 'Azure Phoenix', 'AZURE PHOENIX', '#3ab0ff', '#0a2a6a', 170, 1.05, { kind: 'ember', colors: ['#d8f8ff', '#3ab0ff', '#0a3a8a'], rise: 1 }, 'Reborn in colder, brighter fire.'),
  as('chrono', 'gilded', 'Gilded Hour', 'CHRONO FRACTURE: GILDED HOUR', '#ffd45a', '#5a3a08', -142, 1.05, { kind: 'spark', colors: ['#fff8d0', '#ffd45a', '#a8661c'], rise: 0.3 }, 'Time stops, and turns to gold.'),
  as('leviathan', 'abyssal', 'Abyssal Leviathan', 'WAKE OF THE ABYSS', '#b46bff', '#1a0a3a', 95, 1.1, { kind: 'glow', colors: ['#f0d8ff', '#b46bff', '#3a1060'], rise: 0.8 }, 'Something older stirs beneath the tide.'),
  as('worldTree', 'autumn', 'Autumn Yggdrasil', 'THE WORLD TREE IN AUTUMN', '#ff8a2a', '#5a2a08', 30, 0.95, { kind: 'petal', colors: ['#ffe0a0', '#ff8a2a', '#a8400a'], rise: -0.5 }, 'Every falling leaf is a blessing.', true),
  as('stormKing', 'crimson', 'Crimson Tempest', 'WRATH OF THE CRIMSON KING', '#ff3a4a', '#3a0810', 130, 1.15, { kind: 'spark', colors: ['#fff0f0', '#ff5a6a', '#8a0a1a'], rise: 0.6 }, 'His lightning runs red now.'),
  as('abyssalRift', 'celestial', 'Celestial Rift', 'THE CELESTIAL RIFT', '#5ae0ff', '#0a2a4a', -95, 1.05, { kind: 'star', colors: ['#ffffff', '#9af0ff', '#2a7aaa'], rise: 0.4 }, 'The void opens onto a sky full of stars.'),
];

export const COSMETICS: Cosmetic[] = [...HERO_SKINS, ...AUG_SKINS];
export const COSMETIC: Record<string, Cosmetic> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));

export const skinsOf = (hero: HeroId) => HERO_SKINS.filter((s) => s.hero === hero);
export const augSkinsOf = (aug: string) => AUG_SKINS.filter((s) => s.aug === aug);

/** short label: "Garrick · Obsidian Oath" */
export const cosmeticOwner = (c: Cosmetic) => (c.kind === 'hero' ? HEROES[c.hero].name : AUG_NAMES[c.aug] ?? c.aug);

export const AUG_NAMES: Record<string, string> = {
  heavensVerdict: "Heaven's Verdict", dragonCovenant: "Dragon's Covenant", blackSun: 'Black Sun', myriadEdge: 'Blade Tempest',
  starfall: 'Falling Stars', phoenix: 'Phoenix', chrono: 'Chrono Fracture', leviathan: "Leviathan's Wake",
  worldTree: 'Bloom of the World Tree', stormKing: 'Wrath of the Storm King', abyssalRift: 'Abyssal Rift',
};
