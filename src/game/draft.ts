/**
 * Draft mode (experimental): no shop, no gold, no rerolls. Before the match
 * every player makes 5 picks, one at a time, each from 3 freshly offered
 * cards. Skirmish (5v5) cards hold one hero; Warfront (10v10) cards hold a
 * pact of two heroes that share a class. The drafted team is the whole team:
 * the field is always full, and heroes grow through Ascension instead of
 * fusion (an extra card in the augment offer every other round: +1 star).
 */
import { HEROES, HERO_IDS, type HeroId } from '../data/heroes';
import { CLASS_IDS, BREAKS, type ClassId } from '../data/classes';
import { AUGS } from '../data/augments';
import { Rng } from '../sim/rng';
import { classCounts } from '../sim/traits';
import type { Mode } from './game';

export const DRAFT_PICKS = 5;
export const ASCENSION = 'ascension';

/** heroes per card: 1 in Skirmish, 2 (a pact) in Warfront */
export const perCard = (mode: Mode) => (mode === '10v10' ? 2 : 1);
export const teamSize = (mode: Mode) => DRAFT_PICKS * perCard(mode);

export interface DraftUnit {
  hero: HeroId;
  star: number;
}

export interface DraftCard {
  units: DraftUnit[];
  /** Warfront pacts: the class both heroes share */
  pact?: ClassId;
  /** a high-cost hero offered at 2 stars: revealed with extra fanfare */
  exalted: boolean;
}

export interface DraftOffer {
  pick: number;
  cards: DraftCard[];
}

// Ascension lives in the augment table so the augment UI can show it, but it
// is never rolled: the game swaps it into the offer and handles it itself.
AUGS[ASCENSION] ??= {
  id: ASCENSION, name: 'Ascension', tier: 'gold', icon: 'star',
  desc: 'A hero of your choice rises one star (up to 3).',
  apply: () => {},
};

/** rough strength of one hero at a star level (drafting heuristics only) */
const COST_POW = [0, 1, 1.25, 1.6, 2.0, 2.4];
export const unitPower = (u: DraftUnit) => COST_POW[HEROES[u.hero].cost] * (u.star === 1 ? 1 : u.star === 2 ? 1.8 : 3.24);

/** cheap heroes always come as veterans (2★); mid-cost sometimes; top-cost rarely (exalted) */
function starFor(h: HeroId, rng: Rng) {
  const c = HEROES[h].cost;
  if (c <= 2) return 2;
  if (c === 3) return rng.chance(0.25) ? 2 : 1;
  return rng.chance(0.07) ? 2 : 1;
}

const card = (units: DraftUnit[], pact?: ClassId): DraftCard => ({
  units, pact, exalted: units.some((u) => u.star >= 2 && HEROES[u.hero].cost >= 3),
});

/**
 * Offer for pick `pick` (0-based). Skirmish: one card from each cost band
 * (4-5, 3, 1-2), never a hero you already drafted. Warfront: three pacts of
 * different classes; repeats across picks are allowed (10 slots, 10 heroes).
 */
export function makeDraftOffer(mode: Mode, pick: number, owned: DraftUnit[], rng: Rng): DraftOffer {
  if (perCard(mode) === 2) {
    const classes = rng.shuffle([...CLASS_IDS]).slice(0, 3);
    const cards = classes.map((c) => {
      const of = rng.shuffle(HERO_IDS.filter((h) => HEROES[h].classes.includes(c)));
      // lead with the pricier hero so the card reads left to right
      const two = of.slice(0, 2).sort((a, b) => HEROES[b].cost - HEROES[a].cost);
      return card(two.map((h) => ({ hero: h, star: starFor(h, rng) })), c);
    });
    return { pick, cards };
  }
  const have = new Set(owned.map((u) => u.hero));
  const taken = new Set<HeroId>();
  const bands = rng.shuffle([[4, 5], [3], [1, 2]]);
  const cards = bands.map((band) => {
    let cands = HERO_IDS.filter((h) => !have.has(h) && !taken.has(h) && band.includes(HEROES[h].cost));
    if (!cands.length) cands = HERO_IDS.filter((h) => !have.has(h) && !taken.has(h));
    if (!cands.length) cands = HERO_IDS.filter((h) => !taken.has(h));
    const h = rng.pick(cands);
    taken.add(h);
    return card([{ hero: h, star: starFor(h, rng) }]);
  });
  return { pick, cards };
}

/** class counts if `add` joined `team` */
export function countsWith(team: DraftUnit[], add: DraftUnit[] = []) {
  return classCounts([...team, ...add]);
}

/** how good a card is for a team (bots; also used to pre-highlight nothing — the player decides) */
export function scoreCard(c: DraftCard, team: DraftUnit[], favs: ClassId[], rng: Rng) {
  const before = countsWith(team), after = countsWith(team, c.units);
  let s = c.units.reduce((a, u) => a + unitPower(u), 0);
  for (const cl of CLASS_IDS) {
    const gained = BREAKS.filter((b) => after[cl] >= b && before[cl] < b).length;
    s += gained * (cl === 'ironclad' || cl === 'hunter' ? 0.55 : 0.5);
    if (favs.includes(cl)) s += (after[cl] - before[cl]) * 0.3;
  }
  // a team needs a front line
  const melee = [...team, ...c.units].filter((u) => HEROES[u.hero].stats.range <= 1).length;
  if (team.length >= 2 && melee === 0) s -= 0.6;
  return s + (rng.next() - 0.5) * 0.5;
}

/** a bot's whole draft, made in one go */
export function botDraft(mode: Mode, favs: ClassId[], rng: Rng): DraftUnit[] {
  const team: DraftUnit[] = [];
  for (let k = 0; k < DRAFT_PICKS; k++) {
    const o = makeDraftOffer(mode, k, team, rng);
    let best = o.cards[0], bs = -1e9;
    for (const c of o.cards) {
      const s = scoreCard(c, team, favs, rng);
      if (s > bs) { bs = s; best = c; }
    }
    team.push(...best.units);
  }
  return team;
}
