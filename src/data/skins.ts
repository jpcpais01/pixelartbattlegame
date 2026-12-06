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
 * Hero skins: two per hero, painted over the hero's own body (tools/pix2/<hero>.ts, SKIN branches),
 * each changing the silhouette; the legendary one transforms the most.
 */
export const HERO_SKINS: HeroSkin[] = [
  hs('halvard', 'frost', 'Frostwarden', 'epic', '#8ad8ff', '#1a2a4a', { hue: 200, sat: 1 }, 'The north wall never thaws, and neither does he.'),
  hs('halvard', 'sun', 'Sunforged Paladin', 'legendary', '#ffe08a', '#c87a1a', { hue: 45, sat: 1.1 }, 'Wings of dawn, a shield that burns like noon.'),
  hs('elowen', 'autumn', 'Autumn Stag', 'epic', '#f08a3a', '#4a1a10', { hue: 25, sat: 1.1 }, 'Every arrow falls like a maple leaf.'),
  hs('elowen', 'moon', 'Moonlit Hart', 'legendary', '#c8d0ff', '#2a2a6a', { hue: 245, sat: 1 }, 'She hunts by the light of a moon she carries.'),
  hs('rook', 'pumpkin', 'Harvest King', 'epic', '#ffa83a', '#3a2a10', { hue: 30, sat: 1.15 }, 'The fields crowned him on the last night of harvest.'),
  hs('rook', 'plague', 'Plague Crow Lord', 'legendary', '#b88aff', '#1a1028', { hue: 275, sat: 1 }, 'The crows answer to a darker master now.'),
  hs('hilde', 'steam', 'Steamwright', 'epic', '#e8a060', '#2a3a3a', { hue: 28, sat: 1 }, 'More pressure. Always more pressure.'),
  hs('hilde', 'dragon', 'Dragonforge', 'legendary', '#ff5a2a', '#1a0a0a', { hue: 12, sat: 1.2 }, 'She slew the wyrm, then made it her cannon.'),
  hs('sayo', 'shrine', 'Moon Shrine Kitsune', 'epic', '#d8b0ff', '#3a1a4a', { hue: 280, sat: 1 }, 'Five tails, one blade, a silent shrine.'),
  hs('sayo', 'inferno', 'Nine-Tailed Inferno', 'legendary', '#ffc83a', '#1a0a08', { hue: 40, sat: 1.2 }, 'Nine tails, nine fires, no mercy.'),
  hs('tomo', 'lotus', 'Lotus Pond Sage', 'epic', '#ff9ac8', '#1a4a3a', { hue: 330, sat: 1 }, 'Patience blooms.'),
  hs('tomo', 'pagoda', 'Mountain Temple', 'legendary', '#ffc84a', '#4a2a1a', { hue: 42, sat: 1.1 }, 'He carries the temple, and the temple carries him.'),
  hs('vesper', 'luna', 'Luna Moth', 'epic', '#8af0b0', '#1a3a3a', { hue: 145, sat: 1 }, 'Pale wings under a pale moon.'),
  hs('vesper', 'queen', "Death's-Head Queen", 'legendary', '#ffc84a', '#1a0a10', { hue: 45, sat: 1.15 }, 'The skull on her wings is a promise.'),
  hs('grimmet', 'grove', 'Mossback Grove', 'epic', '#8ae05a', '#2a3a1a', { hue: 110, sat: 1 }, 'A century asleep in the forest left its mark.'),
  hs('grimmet', 'obsidian', 'Obsidian Titan', 'legendary', '#ff7a2a', '#0e0c14', { hue: 20, sat: 1.25 }, 'Born again in the mountain\'s heart.'),
  hs('sable', 'oni', 'Bone Oni', 'epic', '#ff4a4a', '#2a0a10', { hue: 0, sat: 1.1 }, 'The mask grew horns. The ink grew teeth.'),
  hs('sable', 'void', 'Void Calligrapher', 'legendary', '#ffd870', '#0c0c1a', { hue: 45, sat: 1.1 }, 'Writes the night sky, one stroke at a time.'),
  hs('lumi', 'coral', 'Coral Bloom', 'epic', '#ff8a6a', '#1a4a4a', { hue: 15, sat: 1.05 }, 'The reef sings back.'),
  hs('lumi', 'abyss', 'Abyssal Lantern', 'legendary', '#a8ff7a', '#060814', { hue: 110, sat: 1.1 }, 'Light from where light never reaches.'),
];

const as = (aug: string, skin: string, name: string, title: string, color: string, color2: string, rot: number, sat: number, garnish: AugSkin['garnish'], line: string, mono = false): AugSkin =>
  ({ id: `${aug}@${skin}`, kind: 'aug', aug, name, rarity: 'legendary', title, color, color2, rot, sat, garnish, line, ...(mono ? { mono } : {}) });

export const AUG_SKINS: AugSkin[] = [
  as('firstForge', 'starmetal', 'Starmetal Forge', 'HAMMER OF THE STAR FORGE', '#7ad8ff', '#0a2a5a', 175, 1.05, { kind: 'spark', colors: ['#ffffff', '#9ae8ff', '#2a6ab8'], rise: 0.8 }, 'Struck from a fallen star, still cold.'),
  as('firstForge', 'obsidian', 'Obsidian Forge', 'HAMMER OF THE OBSIDIAN FORGE', '#c86aff', '#2a0a3a', 265, 1.05, { kind: 'ember', colors: ['#f0d0ff', '#c86aff', '#4a1068'], rise: 1 }, 'Black glass, violet fire.'),
  as('lanternNight', 'spirit', 'Spirit Lanterns', 'NIGHT OF A HUNDRED SPIRITS', '#7affd8', '#0a4a3a', 140, 1.0, { kind: 'glow', colors: ['#e0fff4', '#7affd8', '#1a7a5a'], rise: 0.6 }, 'Every lantern carries someone home.'),
  as('lanternNight', 'moonpaper', 'Moonpaper Lanterns', 'NIGHT OF SILVER LANTERNS', '#d8e4ff', '#3a4a6a', 210, 0.9, { kind: 'star', colors: ['#ffffff', '#d8e4ff', '#6a7aa8'], rise: 0.4 }, 'Paper folded from the moon itself.', true),
  as('heavenBrush', 'gold', 'Gold Leaf', 'THE GILDED BRUSHSTROKE', '#ffd45a', '#6a3a08', 40, 0.9, { kind: 'spark', colors: ['#fff8d0', '#ffd45a', '#a8661c'], rise: 0.3 }, 'Heaven signs its decrees in gold.', true),
  as('heavenBrush', 'jade', 'Jade Ink', 'THE JADE BRUSHSTROKE', '#3affa8', '#0a4a2a', 150, 1.1, { kind: 'petal', colors: ['#d8ffe8', '#3affa8', '#0a6a3a'], rise: -0.4 }, 'Ink ground from a jade mountain.'),
  as('auroraCrown', 'ember', 'Ember Aurora', 'CROWN OF THE EMBER AURORA', '#ff8a3a', '#5a1a08', 190, 1.15, { kind: 'ember', colors: ['#ffe0a0', '#ff8a3a', '#a8300a'], rise: 1 }, 'A northern sky, set on fire.'),
  as('auroraCrown', 'rose', 'Rose Aurora', 'CROWN OF THE ROSE AURORA', '#ff7ab0', '#5a0a3a', 110, 1.05, { kind: 'petal', colors: ['#ffe0ec', '#ff7ab0', '#a03a6a'], rise: -0.3 }, 'Ice that blooms.'),
  as('greatBell', 'jade', 'Jade Bell', 'TOLL OF THE JADE BELL', '#5affc0', '#0a4a3a', 120, 1.0, { kind: 'glow', colors: ['#d8fff0', '#5affc0', '#0a6a4a'], rise: 0.6 }, 'Carved from one stone; it rings green.'),
  as('greatBell', 'void', 'Void Bell', 'TOLL OF THE HOLLOW BELL', '#a86aff', '#1a0a3a', 230, 1.1, { kind: 'star', colors: ['#f0d8ff', '#a86aff', '#3a1060'], rise: 0.4 }, 'It rings from the other side.'),
  as('drownedMoon', 'blood', 'Blood Tide', 'TIDE OF THE BLOOD MOON', '#ff3a4a', '#3a0810', 160, 1.15, { kind: 'ember', colors: ['#ff9a8a', '#ff3a4a', '#4a0408'], rise: -0.5 }, 'The tide comes in red tonight.'),
  as('drownedMoon', 'sun', 'Sunken Sun', 'TIDE OF THE DROWNED SUN', '#ffd45a', '#6a3a10', 42, 0.9, { kind: 'spark', colors: ['#ffffff', '#ffe88a', '#c88a1a'], rise: 0.5 }, 'Even the sun sank here once.', true),
  as('heavensVerdict', 'infernal', 'Infernal Verdict', 'INFERNAL VERDICT', '#ff3a2a', '#5a0a08', -55, 1.15, { kind: 'ember', colors: ['#ffd27a', '#ff6a1a', '#a01a08'], rise: 1 }, 'The sky judges. Hell carries out the sentence.'),
  as('heavensVerdict', 'moonlit', 'Moonlit Verdict', 'VERDICT OF THE PALE MOON', '#a8d8ff', '#1a2a5a', 175, 0.8, { kind: 'star', colors: ['#ffffff', '#cfe8ff', '#5a7ab8'], rise: -0.3 }, 'Judged by silver light.', true),
  as('dragonCovenant', 'jade', 'Jade Covenant', 'JADE COVENANT', '#2affa0', '#0a4a30', 130, 1.05, { kind: 'glow', colors: ['#d8ffe8', '#2affa0', '#0a6a3a'], rise: 0.6 }, 'An older dragon answers the oath.'),
  as('dragonCovenant', 'storm', 'Storm Covenant', 'COVENANT OF THE STORM DRAGON', '#7ab0ff', '#0a1a4a', -150, 1.1, { kind: 'spark', colors: ['#ffffff', '#9ac8ff', '#2a4aa8'], rise: 0.6 }, 'It breathes lightning now.'),
  as('blackSun', 'bloodmoon', 'Blood Moon Eclipse', 'ECLIPSE OF THE BLOOD MOON', '#ff2a3a', '#2a0408', 95, 1.2, { kind: 'ember', colors: ['#ff9a8a', '#ff2a3a', '#4a0408'], rise: -0.5 }, 'The moon bleeds over the battlefield.'),
  as('blackSun', 'white', 'White Sun', 'THE BLINDING WHITE SUN', '#fff0c0', '#5a4a2a', 40, 0.6, { kind: 'spark', colors: ['#ffffff', '#fff0c0', '#b8a060'], rise: 0.3 }, 'Too bright to look at.', true),
  as('starfall', 'golden', 'Golden Requiem', 'REQUIEM OF GOLDEN STARS', '#ffd45a', '#6a3a10', 42, 0.85, { kind: 'star', colors: ['#ffffff', '#ffe88a', '#c88a1a'], rise: -0.8 }, 'Every falling star is a gold coin from heaven.', true),
  as('starfall', 'comet', 'Emerald Comets', 'RAIN OF EMERALD COMETS', '#5affa0', '#0a4a2a', 120, 1.1, { kind: 'glow', colors: ['#e0ffe8', '#5affa0', '#0a6a3a'], rise: -0.6 }, 'Green fire from a far sky.'),
  as('phoenix', 'azure', 'Azure Phoenix', 'AZURE PHOENIX', '#3ab0ff', '#0a2a6a', 170, 1.05, { kind: 'ember', colors: ['#d8f8ff', '#3ab0ff', '#0a3a8a'], rise: 1 }, 'Reborn in colder, brighter fire.'),
  as('phoenix', 'shadow', 'Shadow Phoenix', 'PHOENIX OF THE BLACK FLAME', '#c86aff', '#1a0a2a', 250, 1.1, { kind: 'ember', colors: ['#f0d0ff', '#c86aff', '#3a0a58'], rise: 1 }, 'It rises from its own shadow.'),
  as('leviathan', 'abyssal', 'Abyssal Leviathan', 'WAKE OF THE ABYSS', '#b46bff', '#1a0a3a', 95, 1.1, { kind: 'glow', colors: ['#f0d8ff', '#b46bff', '#3a1060'], rise: 0.8 }, 'Something older stirs beneath the tide.'),
  as('leviathan', 'coral', 'Coral Leviathan', 'WAKE OF THE CORAL KING', '#ff8a6a', '#5a1a10', -160, 1.05, { kind: 'petal', colors: ['#ffe0d8', '#ff8a6a', '#a83a2a'], rise: 0.6 }, 'Its scales grew a reef.'),
];

export const COSMETICS: Cosmetic[] = [...HERO_SKINS, ...AUG_SKINS];
export const COSMETIC: Record<string, Cosmetic> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));

export const skinsOf = (hero: HeroId) => HERO_SKINS.filter((s) => s.hero === hero);
export const augSkinsOf = (aug: string) => AUG_SKINS.filter((s) => s.aug === aug);

/** short label: "Garrick · Obsidian Oath" */
export const cosmeticOwner = (c: Cosmetic) => (c.kind === 'hero' ? HEROES[c.hero].name : AUG_NAMES[c.aug] ?? c.aug);

export const AUG_NAMES: Record<string, string> = {
  firstForge: 'Hammer of the First Forge', lanternNight: 'Night of a Hundred Lanterns', heavenBrush: 'The Heavenly Brushstroke',
  auroraCrown: 'Crown of the Aurora', greatBell: 'Toll of the Great Bell', drownedMoon: 'Tide of the Drowned Moon',
  heavensVerdict: "Heaven's Verdict", dragonCovenant: "Dragon's Covenant", blackSun: 'Black Sun',
  starfall: 'Falling Stars', phoenix: 'Phoenix', leviathan: "Leviathan's Wake",
};
