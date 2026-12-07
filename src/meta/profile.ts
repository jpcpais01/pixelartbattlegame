/**
 * The player's profile, saved in localStorage: wallet (Gold, Starshards,
 * Stardust), owned cosmetics, what is equipped, gacha pity counters and a
 * pull history. Everything is in-game currency: there are no real payments;
 * the "packs" in the store are test purchases that only grant Starshards.
 */
import { HEROES, type HeroId } from '../data/heroes';
import { COSMETIC, HERO_SKINS, AUG_SKINS, type HeroSkin, type AugSkin } from '../data/skins';

export type Currency = 'gold' | 'shards' | 'dust';

export interface PullRecord { id: string; rarity: string; t: number; dupe?: boolean }

export interface Profile {
  v: 1;
  gold: number;
  shards: number;
  dust: number;
  tickets: number;
  owned: string[];
  /** hero -> equipped skin id (absent = default look) */
  equip: Partial<Record<HeroId, string>>;
  /** legendary augment -> equipped cinematic skin id */
  augEquip: Record<string, string>;
  pity: { legendary: number; epic: number };
  pulls: number;
  /** yyyy-mm-dd of the last daily gift */
  daily: string;
  welcome: boolean;
  history: PullRecord[];
  /** cosmetics seen in the collection (for "new" badges) */
  seen: string[];
  /** commander card on the home screen */
  name: string;
  avatar: HeroId;
  xp: number;
  runs: number;
  /** runs finished in 1st place */
  firsts: number;
  /** best finishing place (0 = no run yet) */
  best: number;
}

const KEY = 'aetherfall.profile.v1';

function fresh(): Profile {
  return { v: 1, gold: 1500, shards: 0, dust: 0, tickets: 0, owned: [], equip: {}, augEquip: {}, pity: { legendary: 0, epic: 0 }, pulls: 0, daily: '', welcome: false, history: [], seen: [], name: 'Commander', avatar: 'halvard', xp: 0, runs: 0, firsts: 0, best: 0 };
}

function load(): Profile {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = { ...fresh(), ...JSON.parse(raw) } as Profile;
      p.owned = p.owned.filter((id) => COSMETIC[id]);
      // a save from before the roster rebuild can name a retired hero as the avatar (the profile card crashed on it)
      if (!(p.avatar in HEROES)) p.avatar = 'halvard';
      for (const k of Object.keys(p.equip)) if (!(k in HEROES) || !COSMETIC[(p.equip as Record<string, string>)[k]]) delete (p.equip as Record<string, string>)[k];
      for (const k of Object.keys(p.augEquip)) if (!COSMETIC[p.augEquip[k]]) delete p.augEquip[k];
      return p;
    }
  } catch { /* private mode: start fresh */ }
  return fresh();
}

export const profile: Profile = load();

const listeners = new Set<() => void>();
export function onProfile(fn: () => void) { listeners.add(fn); return () => listeners.delete(fn); }

/** debug/preview pages wear cosmetics in memory only and must never write the real profile */
let readOnly = false;
export function saveProfile() {
  if (readOnly) { for (const f of [...listeners]) f(); return; }
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch { /* quota or private mode */ }
  for (const f of [...listeners]) f();
}

export const owns = (id: string) => profile.owned.includes(id);

export function grant(id: string) {
  if (!owns(id)) profile.owned.push(id);
}

export function canAfford(cur: Currency, n: number) { return profile[cur] >= n; }

export function spend(cur: Currency, n: number): boolean {
  if (profile[cur] < n) return false;
  profile[cur] -= n;
  saveProfile();
  return true;
}

export function earn(cur: Currency, n: number) {
  profile[cur] += n;
  saveProfile();
}

// ------------------------------------------------------------------ equip
export function equippedSkin(hero: string): HeroSkin | null {
  const id = profile.equip[hero as HeroId];
  const c = id ? COSMETIC[id] : null;
  return c && c.kind === 'hero' && owns(id!) ? c : null;
}

export function equippedAugSkin(aug: string): AugSkin | null {
  const id = profile.augEquip[aug];
  const c = id ? COSMETIC[id] : null;
  return c && c.kind === 'aug' && owns(id!) ? c : null;
}

/** equip a skin (or the default look with id = null) */
export function equip(target: string, id: string | null, kind: 'hero' | 'aug') {
  const map = kind === 'hero' ? (profile.equip as Record<string, string>) : profile.augEquip;
  if (id) map[target] = id;
  else delete map[target];
  saveProfile();
}

// ------------------------------------------------------------------ daily
/** the player's local calendar day (the daily chest resets at their midnight, not at UTC midnight) */
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const dailyReady = () => profile.daily !== today();
export const DAILY = { shards: 160, gold: 300 };
export function claimDaily(): boolean {
  if (!dailyReady()) return false;
  profile.daily = today();
  profile.shards += DAILY.shards;
  profile.gold += DAILY.gold;
  saveProfile();
  return true;
}

export const WELCOME = { shards: 3200, gold: 2500 };
export function claimWelcome(): boolean {
  if (profile.welcome) return false;
  profile.welcome = true;
  profile.shards += WELCOME.shards;
  profile.gold += WELCOME.gold;
  saveProfile();
  return true;
}

// ------------------------------------------------------------------ commander level
/** xp needed to go from level lv to lv + 1 */
export const xpNeed = (lv: number) => 100 + (lv - 1) * 40;
export function levelOf(xp = profile.xp) {
  let lv = 1, into = xp;
  while (into >= xpNeed(lv) && lv < 99) { into -= xpNeed(lv); lv++; }
  // the top level shows a full bar, never more
  return { lv, into: Math.min(into, xpNeed(lv)), need: xpNeed(lv) };
}
/** commander xp for a finished run */
export function runXp(o: { wins: number; place: number; players: number; rounds: number }): number {
  return 30 + o.rounds * 6 + o.wins * 12 + (o.place === 1 ? 120 : o.place <= Math.ceil(o.players / 2) ? 45 : 0);
}
/** book a finished run on the commander card; returns the xp gained */
export function recordRun(o: { wins: number; place: number; players: number; rounds: number }): number {
  const xp = runXp(o);
  profile.xp += xp;
  profile.runs += 1;
  if (o.place === 1) profile.firsts += 1;
  profile.best = profile.best ? Math.min(profile.best, o.place) : o.place;
  saveProfile();
  return xp;
}

/** gold earned by a finished run (shown on the game-over screen) */
export function runReward(o: { wins: number; place: number; players: number; rounds: number }): number {
  const base = 60 + o.rounds * 10 + o.wins * 25;
  const top = o.place === 1 ? 250 : o.place <= Math.ceil(o.players / 2) ? 100 : 0;
  return base + top;
}

/**
 * Debug / recording: `?skins=epic|legendary` wears every hero skin of that
 * rarity, `&augskins` every legendary cinematic skin and `&wear=id,id` just
 * those cosmetics (the in-battle preview), for this page load only: the
 * profile turns read-only so nothing is saved.
 */
{
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  const want = q?.get('skins');
  const wear = q?.get('wear');
  if (want || wear || q?.has('augskins')) readOnly = true;
  if (wear) for (const id of wear.split(',')) {
    const c = COSMETIC[id];
    if (!c) continue;
    grant(id);
    if (c.kind === 'hero') profile.equip[c.hero] = id; else profile.augEquip[c.aug] = id;
  }
  if (want || q?.has('augskins')) {
    if (want) for (const s of HERO_SKINS) if (s.rarity === want) { grant(s.id); profile.equip[s.hero] = s.id; }
    if (q?.has('augskins')) for (const s of AUG_SKINS) { grant(s.id); profile.augEquip[s.aug] = s.id; }
  }
}
