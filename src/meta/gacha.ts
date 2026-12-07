/**
 * Celestial Summons: the gacha. Pulls cost Starshards (or Summon Tickets).
 *
 * Rates: Legendary 2% (soft pity from pull 50, +6% per pull, guaranteed by
 * 70), Epic 15% (guaranteed at least every 10 pulls), Rare otherwise. Half of
 * all Legendaries are one of the three featured cosmetics of the day.
 * Rares are loot (Gold, Stardust, a few Starshards). A duplicate cosmetic
 * turns into Stardust, which buys any skin outright in the store.
 */
import { COSMETICS, COSMETIC, type Cosmetic, type Rarity } from '../data/skins';
import { profile, saveProfile, owns, grant, today } from './profile';

export const COST = { one: 160, ten: 1600 };
export const RATES = { legendary: 0.02, epic: 0.15 };
export const PITY = { soft: 50, hard: 70, epic: 10 };
export const DUPE_DUST: Record<Rarity, number> = { rare: 0, epic: 120, legendary: 400 };

export interface Loot { id: string; kind: 'loot'; rarity: 'rare'; name: string; cur: 'gold' | 'dust' | 'shards'; amount: number; icon: string }

export type PullResult = { item: Cosmetic | Loot; rarity: Rarity; dupe: boolean; dust: number; featured: boolean; isNew: boolean };

const LOOT: Omit<Loot, 'id' | 'kind' | 'rarity'>[] = [
  { name: 'Gold Pouch', cur: 'gold', amount: 250, icon: 'coin' },
  { name: 'Gold Chest', cur: 'gold', amount: 600, icon: 'coin' },
  { name: 'Stardust', cur: 'dust', amount: 25, icon: 'dust' },
  { name: 'Stardust Jar', cur: 'dust', amount: 60, icon: 'dust' },
  { name: 'Starshards', cur: 'shards', amount: 30, icon: 'shard' },
];

/** deterministic daily seed */
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function seeded(seed: number) {
  let s = seed || 1;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** three featured legendaries of the day: two hero skins and one cinematic */
export function featured(day = today()): Cosmetic[] {
  const r = seeded(hash('feat' + day));
  const heroes = COSMETICS.filter((c) => c.kind === 'hero' && c.rarity === 'legendary');
  const augs = COSMETICS.filter((c) => c.kind === 'aug');
  const pick = <T,>(a: T[]) => a.splice(Math.floor(r() * a.length), 1)[0];
  // falls back to cinematics if a catalogue ever has no legendary hero skins
  const out: Cosmetic[] = [];
  for (let i = 0; i < 2; i++) out.push(heroes.length ? pick(heroes) : pick(augs));
  out.push(pick(augs));
  return out.filter(Boolean);
}

/** probability of a legendary on the next pull */
export function legendaryChance(pity = profile.pity.legendary) {
  if (pity + 1 >= PITY.hard) return 1;
  if (pity + 1 <= PITY.soft) return RATES.legendary;
  return Math.min(1, RATES.legendary + (pity + 1 - PITY.soft) * 0.06);
}

const rand = () => Math.random();

function pullOne(feat: Cosmetic[]): PullResult {
  const p = profile.pity;
  let rarity: Rarity;
  if (rand() < legendaryChance()) rarity = 'legendary';
  else if (p.epic + 1 >= PITY.epic || rand() < RATES.epic / (1 - RATES.legendary)) rarity = 'epic';
  else rarity = 'rare';
  p.legendary = rarity === 'legendary' ? 0 : p.legendary + 1;
  p.epic = rarity === 'rare' ? p.epic + 1 : 0;
  profile.pulls++;
  // nothing of this rarity in the catalogue: it becomes loot
  if (rarity !== 'rare' && !COSMETICS.some((c) => c.rarity === rarity)) rarity = 'rare';
  if (rarity === 'rare') {
    const l = LOOT[Math.floor(rand() * LOOT.length)];
    const item: Loot = { ...l, id: 'loot:' + l.name, kind: 'loot', rarity: 'rare' };
    profile[l.cur] += l.amount;
    profile.history.unshift({ id: item.id, rarity, t: Date.now() });
    return { item, rarity, dupe: false, dust: 0, featured: false, isNew: false };
  }
  let pool = COSMETICS.filter((c) => c.rarity === rarity);
  let isFeat = false;
  if (rarity === 'legendary' && feat.length && rand() < 0.5) { pool = feat; isFeat = true; }
  // prefer things the player doesn't own yet (3x weight) so collections fill up
  const w = pool.map((c) => (owns(c.id) ? 1 : 3));
  let k = rand() * w.reduce((a, b) => a + b, 0), i = 0;
  while (k >= w[i] && i < w.length - 1) k -= w[i++];
  const item = pool[i];
  const dupe = owns(item.id);
  const dust = dupe ? DUPE_DUST[rarity] : 0;
  if (dupe) profile.dust += dust;
  else grant(item.id);
  profile.history.unshift({ id: item.id, rarity, t: Date.now(), dupe });
  return { item, rarity, dupe, dust, featured: isFeat, isNew: !dupe };
}

export type PayWith = 'shards' | 'ticket';

export function canPull(n: 1 | 10, pay: PayWith) {
  return pay === 'ticket' ? profile.tickets >= n : profile.shards >= (n === 1 ? COST.one : COST.ten);
}

/** spend and pull n times (a 10-pull always holds at least one Epic) */
export function pull(n: 1 | 10, pay: PayWith = 'shards'): PullResult[] | null {
  if (!canPull(n, pay)) return null;
  if (pay === 'ticket') profile.tickets -= n;
  else profile.shards -= n === 1 ? COST.one : COST.ten;
  const feat = featured();
  const out: PullResult[] = [];
  for (let i = 0; i < n; i++) out.push(pullOne(feat));
  if (n === 10 && !out.some((r) => r.rarity !== 'rare')) {
    // swap the last rare for an epic (refund its loot)
    const last = out[9].item as Loot;
    profile[last.cur] -= last.amount;
    profile.history.shift();
    // the swapped pull doesn't count twice toward legendary pity or the pull total
    profile.pity.legendary = Math.max(0, profile.pity.legendary - 1);
    profile.pulls--;
    profile.pity.epic = PITY.epic;
    out[9] = pullOne(feat);
  }
  profile.history = profile.history.slice(0, 120);
  saveProfile();
  return out;
}

/** cosmetic lookup that also understands loot ids */
export function itemOf(id: string): Cosmetic | null { return COSMETIC[id] ?? null; }
