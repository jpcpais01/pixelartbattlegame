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

export const HERO_SKINS: HeroSkin[] = [
  hs('garrick', 'obsidian', 'Obsidian Oath', 'epic', '#ff3a44', '#2a1030', { hue: 356, sat: 1.1 }, 'He swore a darker vow, and kept it.'),
  hs('garrick', 'celestial', 'Celestial Sovereign', 'legendary', '#ffe08a', '#3a92d8', { hue: null, sat: 0.85 }, 'Crowned by the dawn itself.'),
  hs('valka', 'ember', 'Emberforged', 'epic', '#ff8a2a', '#4a1612', { hue: 22, sat: 1.1 }, 'Frost was never her only weapon.'),
  hs('valka', 'aurora', 'Aurora Queen', 'legendary', '#3af0b0', '#ff5ad8', { hue: 155, sat: 1.1 }, 'The northern lights bow to her.'),
  hs('vex', 'crimson', 'Crimson Tempest', 'epic', '#ff4a5a', '#e4e4f0', { hue: 355, sat: 1 }, 'Red lightning never strikes twice.'),
  hs('vex', 'neon', 'Neon Phantom', 'legendary', '#ff2ad8', '#2af0ff', { hue: 305, sat: 1.15 }, 'A glitch in the storm.'),
  hs('mirelle', 'abyssal', 'Abyssal Siren', 'epic', '#2ae0f0', '#6a2ab0', { hue: 285, sat: 1 }, 'Her song carries from the deep.'),
  hs('mirelle', 'coral', 'Coral Empress', 'legendary', '#ff6aa0', '#f6c444', { hue: 335, sat: 1 }, 'Pearls rise wherever she walks.'),
  hs('korrin', 'frost', 'Frostbeard', 'epic', '#a8dcff', '#4a80a8', { hue: 195, sat: 0.9 }, 'Forged in a glacier, cooled by nothing.'),
  hs('korrin', 'titan', 'Forge Titan', 'legendary', '#ff8a2a', '#1c1414', { hue: 18, sat: 1.2 }, 'The mountain\'s heart, given a beard.'),
  hs('lirael', 'moonlit', 'Moonlit Waltz', 'epic', '#8ac4ff', '#3a4a8a', { hue: 205, sat: 0.9 }, 'She dances only under a full moon.'),
  hs('lirael', 'sakura', 'Sakura Duelist', 'legendary', '#ff7ab0', '#f6c444', { hue: 335, sat: 0.9 }, 'Every cut scatters blossoms.'),
  hs('seren', 'sunbreaker', 'Sunbreaker', 'epic', '#ffb02a', '#fff2d8', { hue: 38, sat: 1 }, 'He cut the void, and light poured out.'),
  hs('seren', 'abyss', 'Abyss Monarch', 'legendary', '#2affc8', '#0a2a2a', { hue: 168, sat: 1.1 }, 'King of the space between stars.'),
  hs('oakheart', 'autumn', 'Autumn Elder', 'epic', '#ffa03a', '#7a2a08', { hue: 30, sat: 1 }, 'Old as a thousand harvests.'),
  hs('oakheart', 'spirit', 'Spirit Grove', 'legendary', '#3ae8ff', '#7a96bc', { hue: 186, sat: 1 }, 'The forest remembers its ghosts.'),
  hs('sol', 'bluefire', 'Bluefire', 'epic', '#2a9aff', '#1a2a5a', { hue: 205, sat: 1.05 }, 'Hotter than any red flame.'),
  hs('sol', 'solar', 'Solar Emperor', 'legendary', '#ffe890', '#f6c444', { hue: 45, sat: 0.85 }, 'A sun with a lance.'),
  hs('astra', 'dawn', 'Dawn Oracle', 'epic', '#ff9a7a', '#ffd8c8', { hue: 15, sat: 0.9 }, 'She reads the first light of morning.'),
  hs('astra', 'eclipse', 'Eclipse Weaver', 'legendary', '#ff2a3a', '#0e0a10', { hue: 356, sat: 1.15 }, 'She stitched the sun shut.'),
  hs('pip', 'chrome', 'Chrome Tinker', 'epic', '#2af0ff', '#9aacc0', { hue: 186, sat: 1 }, 'Polished to a mirror shine.'),
  hs('pip', 'gilded', 'Gilded Inventor', 'legendary', '#f6c444', '#c06aff', { hue: 285, sat: 1 }, 'Every bolt is solid gold.'),
  hs('kira', 'gale', 'Crimson Gale', 'epic', '#ff4a5a', '#16121a', { hue: 355, sat: 1 }, 'A red wind before the storm.'),
  hs('kira', 'dragon', 'Spirit Dragon', 'legendary', '#2affa0', '#f6c444', { hue: 150, sat: 1.1 }, 'A jade dragon coils around her steps.'),
  hs('morwen', 'bloodmoon', 'Blood Moon', 'epic', '#ff3a44', '#2a0812', { hue: 355, sat: 1.05 }, 'Her ravens only fly at red moonrise.'),
  hs('morwen', 'starlit', 'Starlit Coven', 'legendary', '#ffe88a', '#3a4a9a', { hue: 45, sat: 1 }, 'She keeps the stars in her hat.'),
  hs('brakka', 'obsidian', 'Obsidian Bull', 'epic', '#ff8a2a', '#141018', { hue: 18, sat: 1.1 }, 'Lava runs where his hooves fall.'),
  hs('brakka', 'king', 'Labyrinth King', 'legendary', '#b04aff', '#f6c444', { hue: 280, sat: 1.1 }, 'Every maze leads to his throne.'),
  hs('nyra', 'night', 'Night Valkyrie', 'epic', '#a06aff', '#10101c', { hue: 268, sat: 1 }, 'She escorts the fallen by starlight.'),
  hs('nyra', 'seraph', 'Celestial Seraph', 'legendary', '#9ae0ff', '#f6c444', { hue: 195, sat: 0.95 }, 'Six wings would have been modest.'),
  hs('tobin', 'magma', 'Magma Shell', 'epic', '#ff6a2a', '#2a1a14', { hue: 18, sat: 1.1 }, 'His shell never quite cooled.'),
  hs('tobin', 'jade', 'Jade Emperor', 'legendary', '#4ae0a0', '#f6c444', { hue: 150, sat: 1 }, 'Carved from a mountain of jade.'),
  hs('zahra', 'nightsand', 'Night Sand', 'epic', '#6a8aff', '#1a1630', { hue: 228, sat: 1 }, 'The dunes sing after dusk.'),
  hs('zahra', 'djinn', 'Djinn Sultana', 'legendary', '#3ad8ff', '#f6c444', { hue: 190, sat: 1.1 }, 'Three wishes, all of them wrath.'),
  hs('glim', 'ruby', 'Ruby Geode', 'epic', '#ff3a5a', '#3a1020', { hue: 350, sat: 1.1 }, 'Crack him open: rubies all the way.'),
  hs('glim', 'cosmic', 'Cosmic Geode', 'legendary', '#c07aff', '#7af0ff', { hue: 280, sat: 1.1 }, 'A pocket of night sky in stone.'),
  hs('fenn', 'toxic', 'Toxic Bloom', 'epic', '#9aff3a', '#2a1a3a', { hue: 95, sat: 1.2 }, 'Do not lick the frog.'),
  hs('fenn', 'prince', 'Frog Prince', 'legendary', '#f6c444', '#3a6aff', { hue: 45, sat: 1 }, 'No kiss required.'),
  hs('akane', 'crimson', 'Crimson Ink', 'epic', '#ff2a3a', '#14101a', { hue: 355, sat: 1.1 }, 'Every stroke draws blood.'),
  hs('akane', 'sumi', 'Sumi Dragon', 'legendary', '#e8e8f0', '#14141c', { hue: null, sat: 0.2 }, 'The ink dragon leaves the scroll.'),
  hs('wren', 'nightingale', 'Nightingale', 'epic', '#7a9aff', '#1a1a30', { hue: 230, sat: 1 }, 'Her song is the last thing you hear.'),
  hs('wren', 'phoenix', 'Phoenix Song', 'legendary', '#ff8a2a', '#ffe07a', { hue: 28, sat: 1.2 }, 'She sings herself back from the ashes.'),
  hs('gorrum', 'baron', 'Brass Baron', 'epic', '#e0a040', '#3a2a1a', { hue: 40, sat: 1 }, 'Polished to a fortune.'),
  hs('gorrum', 'dread', 'Sky Dreadnought', 'legendary', '#ff4a2a', '#2a2a34', { hue: 10, sat: 1.1 }, 'A walking warship with a grudge.'),
  hs('ren', 'oni', 'Oni Mask', 'epic', '#ff3a2a', '#1a1014', { hue: 5, sat: 1.1 }, 'Behind the mask, something grins.'),
  hs('ren', 'kitsune', 'Nine-Tailed Ronin', 'legendary', '#ffb04a', '#ffffff', { hue: 32, sat: 1.1 }, 'Five tails shown. Four kept hidden.'),
  hs('drakhar', 'frost', 'Frost Wyrm', 'epic', '#8ae0ff', '#e8f6ff', { hue: 195, sat: 1 }, 'His breath freezes the sky.'),
  hs('drakhar', 'void', 'Void Emperor', 'legendary', '#a04aff', '#0a0a14', { hue: 275, sat: 1.1 }, 'He devoured a star and kept the crown.'),
  hs('chronia', 'dusk', 'Dusk Sage', 'epic', '#ff8a6a', '#3a2050', { hue: 15, sat: 1 }, 'The hour between hours is hers.'),
  hs('chronia', 'eternity', 'Eternity', 'legendary', '#f6e07a', '#7af0ff', { hue: 50, sat: 1 }, 'She has already seen you lose.'),
];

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
