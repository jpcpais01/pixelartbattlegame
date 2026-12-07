/**
 * A run: 8 players (you + 7 bots), shared hero pool, gold/XP/levels, shop
 * with reroll, 3-to-1 fusion, round-robin battles, augment picks after
 * every round. The view and HUD observe this object.
 */
import { HEROES, HERO_IDS, POOL_SIZE, type HeroId } from '../data/heroes';
import { AUG_LIST, AUGS, type AugTier } from '../data/augments';
import { Rng, hashString } from '../sim/rng';
import { Battle, type UnitSpec } from '../sim/battle';
import { COLS, BENCH, mirror } from '../sim/hex';
import { classCounts } from '../sim/traits';
import { arrange, botAugmentTarget, botPlan } from './bots';
import { ASCENSION, DRAFT_PICKS, botDraft, makeDraftOffer, teamSize, type DraftOffer, type DraftUnit } from './draft';
import { CLASS_IDS, type ClassId } from '../data/classes';

export type Mode = '5v5' | '10v10';
/** classic = shop, gold and fusion; draft = 5 pre-game picks, no shop (experimental) */
export type Variant = 'classic' | 'draft';
export const PLAYER_ROWS = 4; // rows 4..7 are yours
export const BOARD_CELLS = COLS * PLAYER_ROWS;

export interface UnitInst {
  uid: number;
  hero: HeroId;
  star: number;
  augments: string[];
}

export interface Player {
  id: number;
  name: string;
  isBot: boolean;
  color: string;
  hp: number;
  gold: number;
  xp: number;
  level: number;
  streak: number;
  board: (UnitInst | null)[]; // index (row-4)*7+col
  bench: (UnitInst | null)[];
  shop: (HeroId | null)[];
  locked: boolean;
  alive: boolean;
  place: number;
  lastOpp: number;
  lastResult: 'win' | 'loss' | 'draw' | null;
  lastDamage: number;
  /** bot personality */
  favs?: string[];
}

export interface AugOffer {
  tier: AugTier;
  cards: { id: string; rerolled: boolean }[];
  label: string;
}

export const MODES: Record<Mode, { maxLevel: number; xp: number[]; label: string; sub: string }> = {
  '5v5': { maxLevel: 5, xp: [2, 6, 10, 16], label: 'Skirmish', sub: '5 v 5' },
  '10v10': { maxLevel: 10, xp: [2, 2, 4, 8, 12, 20, 28, 36, 44], label: 'Warfront', sub: '10 v 10' },
};

/**
 * shop odds per "odds level" 1..10 (cost 1..5, percent). With only two heroes
 * per cost tier, early shops mix in some 2-costs so they don't fill up with
 * one hero.
 */
export const ODDS = [
  [70, 30, 0, 0, 0],
  [65, 35, 0, 0, 0],
  [55, 35, 10, 0, 0],
  [45, 35, 18, 2, 0],
  [38, 33, 24, 5, 0],
  [28, 36, 27, 8, 1],
  [19, 30, 37, 12, 2],
  [15, 25, 32, 22, 6],
  [10, 20, 25, 35, 10],
  [5, 10, 20, 40, 25],
];
/** at most this many copies of one hero per shop roll (unless the pool leaves no other choice) */
export const SHOP_DUP_CAP = 2;

const BOT_NAMES = ['Ember Duke', 'Mossfang', 'Lady Quill', 'Grimsby', 'Nightjar', 'Saltmarrow', 'Old Tallow', 'Vervain', 'Brass Owl', 'Cinderwick'];
const COLORS = ['#ffd45a', '#ff6b6b', '#6bd6ff', '#9dff6b', '#d18bff', '#ff9e4a', '#6bffd1', '#ff7ad9'];

export class Game {
  rng: Rng;
  round = 0;
  players: Player[] = [];
  pool: Record<HeroId, number>;
  phase: 'draft' | 'plan' | 'battle' | 'result' | 'augment' | 'over' = 'plan';
  /** draft mode: the human's picks so far and the cards on the table */
  drafted: DraftUnit[] = [];
  draftOffer: DraftOffer | null = null;
  private draftRng: Rng | null = null;
  offer: AugOffer | null = null;
  /** the battle the human watches this round */
  battle: Battle | null = null;
  battleOpp = -1;
  /** spec uids -> inst for the current battle (to show augments etc.) */
  private uidSeq = 1;
  listeners = new Set<() => void>();
  log: string[] = [];

  constructor(public mode: Mode, public seed = (Math.random() * 1e9) | 0, public playerName = 'You', public variant: Variant = 'classic') {
    this.rng = new Rng(seed);
    this.pool = Object.fromEntries(HERO_IDS.map((h) => [h, POOL_SIZE[HEROES[h].cost]])) as Record<HeroId, number>;
    const names = this.rng.shuffle([...BOT_NAMES]);
    for (let i = 0; i < 8; i++) {
      this.players.push({
        id: i, name: i === 0 ? playerName : names[i - 1], isBot: i > 0, color: COLORS[i], hp: 100, gold: 0, xp: 0, level: 1, streak: 0,
        board: new Array(BOARD_CELLS).fill(null), bench: new Array(BENCH).fill(null), shop: new Array(5).fill(null), locked: false,
        alive: true, place: 0, lastOpp: -1, lastResult: null, lastDamage: 0,
      });
    }
    if (this.isDraft) this.startDraft();
    else this.startRound();
  }

  get isDraft() {
    return this.variant === 'draft';
  }

  get me() {
    return this.players[0];
  }
  get maxLevel() {
    return this.isDraft ? teamSize(this.mode) : MODES[this.mode].maxLevel;
  }
  changed() {
    for (const l of this.listeners) l();
  }

  // ------------------------------------------------------------ economy
  xpToNext(p: Player) {
    const t = MODES[this.mode].xp;
    return p.level >= this.maxLevel ? 0 : t[p.level - 1];
  }
  addXp(p: Player, n: number) {
    if (p.level >= this.maxLevel) return;
    p.xp += n;
    while (p.level < this.maxLevel && p.xp >= this.xpToNext(p)) {
      p.xp -= this.xpToNext(p);
      p.level++;
    }
    if (p.level >= this.maxLevel) p.xp = 0;
  }
  oddsLevel(p: Player) {
    return this.mode === '5v5' ? Math.min(10, p.level * 2) : p.level;
  }
  odds(p: Player) {
    return ODDS[this.oddsLevel(p) - 1];
  }
  interest(p: Player) {
    return Math.min(5, Math.floor(p.gold / 10));
  }
  streakBonus(p: Player) {
    const s = Math.abs(p.streak);
    return s >= 5 ? 3 : s >= 4 ? 2 : s >= 2 ? 1 : 0;
  }

  rollShop(p: Player) {
    // return current shop to pool
    for (const h of p.shop) if (h) this.pool[h]++;
    p.shop.fill(null);
    const odds = this.odds(p);
    const inShop = (h: HeroId) => p.shop.filter((x) => x === h).length;
    for (let i = 0; i < 5; i++) {
      let r = this.rng.next() * 100, cost = 1;
      for (let c = 0; c < 5; c++) {
        r -= odds[c];
        if (r < 0) { cost = c + 1; break; }
      }
      // pick a hero of that cost weighted by remaining copies, avoiding a 3rd copy of one hero in the same shop;
      // if that cost is empty fall back to cheaper, then pricier tiers, and only then allow the duplicate
      const tiers = [cost, ...[4, 3, 2, 1].filter((c) => c < cost), ...[2, 3, 4, 5].filter((c) => c > cost)];
      let pick: HeroId | null = null;
      for (const capped of [true, false]) {
        for (const c of tiers) {
          const cands = HERO_IDS.filter((h) => HEROES[h].cost === c && this.pool[h] > 0 && (!capped || inShop(h) < SHOP_DUP_CAP));
          const tot = cands.reduce((s, h) => s + this.pool[h], 0);
          if (!tot) continue;
          let k = this.rng.next() * tot;
          for (const h of cands) {
            k -= this.pool[h];
            if (k < 0) { pick = h; break; }
          }
          pick ??= cands[cands.length - 1];
          break;
        }
        if (pick) break;
      }
      p.shop[i] = pick;
      if (pick) this.pool[pick]--;
    }
  }

  reroll(p: Player) {
    if (p.gold < 2) return false;
    p.gold -= 2;
    this.rollShop(p);
    this.changed();
    return true;
  }
  buyXp(p: Player) {
    if (p.gold < 4 || p.level >= this.maxLevel) return false;
    p.gold -= 4;
    this.addXp(p, 4);
    this.changed();
    return true;
  }

  units(p: Player): UnitInst[] {
    return [...p.board, ...p.bench].filter((u): u is UnitInst => !!u);
  }
  boardCount(p: Player) {
    return p.board.filter(Boolean).length;
  }

  /** would buying this hero complete a fusion (so a full bench is fine)? */
  private fusesOnBuy(p: Player, h: HeroId) {
    return this.units(p).filter((u) => u.hero === h && u.star === 1).length >= 2;
  }

  buy(p: Player, slot: number): UnitInst | null {
    const h = p.shop[slot];
    if (!h) return null;
    const cost = HEROES[h].cost;
    if (p.gold < cost) return null;
    const free = p.bench.indexOf(null);
    if (free < 0 && !this.fusesOnBuy(p, h)) return null;
    p.gold -= cost;
    p.shop[slot] = null;
    const u: UnitInst = { uid: this.uidSeq++, hero: h, star: 1, augments: [] };
    if (free >= 0) p.bench[free] = u;
    else {
      // temporarily place in a virtual slot; fusion will consume it
      p.bench.push(u);
    }
    const res = this.fuse(p);
    p.bench.length = BENCH;
    this.changed();
    return res ?? u;
  }

  /** combine 3 copies of the same hero and star into the next star, repeatedly. Returns the top result. */
  fuse(p: Player): UnitInst | null {
    let last: UnitInst | null = null;
    for (let guard = 0; guard < 4; guard++) {
      const all = this.units(p);
      let found: UnitInst[] | null = null;
      for (const u of all) {
        if (u.star >= 3) continue;
        const same = all.filter((o) => o.hero === u.hero && o.star === u.star);
        if (same.length >= 3) { found = same.slice(0, 3); break; }
      }
      if (!found) break;
      // keep the copy that's on the board if any
      const keep = found.find((u) => p.board.includes(u)) ?? found[0];
      const merged: UnitInst = { uid: this.uidSeq++, hero: keep.hero, star: keep.star + 1, augments: found.flatMap((u) => u.augments) };
      for (const u of found) {
        const bi = p.board.indexOf(u);
        if (bi >= 0) p.board[bi] = u === keep ? merged : null;
        const si = p.bench.indexOf(u);
        if (si >= 0) p.bench[si] = u === keep ? merged : null;
      }
      last = merged;
      if (!p.isBot) this.fusions.push({ uid: merged.uid, star: merged.star, hero: merged.hero, t: performance.now?.() ?? 0, from: found.filter((u) => u !== keep).map((u) => u.uid) });
    }
    return last;
  }
  /** recent fusion events for the view to celebrate */
  fusions: { uid: number; star: number; hero: HeroId; t: number; from?: number[] }[] = [];

  sellValue(u: UnitInst) {
    const c = HEROES[u.hero].cost;
    const n = u.star === 1 ? 1 : u.star === 2 ? 3 : 9;
    return u.star === 1 ? c : c * n - 1;
  }
  sell(p: Player, u: UnitInst) {
    const bi = p.board.indexOf(u);
    const si = p.bench.indexOf(u);
    if (bi < 0 && si < 0) return;
    if (bi >= 0) p.board[bi] = null;
    if (si >= 0) p.bench[si] = null;
    p.gold += this.sellValue(u);
    this.pool[u.hero] += u.star === 1 ? 1 : u.star === 2 ? 3 : 9;
    this.changed();
  }

  /** move a unit to a board cell or bench slot (swap if occupied). Enforces the level cap. */
  move(p: Player, u: UnitInst, to: { board?: number; bench?: number }): boolean {
    const fromB = p.board.indexOf(u), fromS = p.bench.indexOf(u);
    if (fromB < 0 && fromS < 0) return false;
    if (to.board !== undefined) {
      const other = p.board[to.board];
      if (fromS >= 0 && !other && this.boardCount(p) >= p.level) return false; // cap
      if (fromB >= 0) { p.board[fromB] = other; }
      else { p.bench[fromS] = other; }
      p.board[to.board] = u;
    } else if (to.bench !== undefined) {
      const other = p.bench[to.bench];
      if (fromB >= 0) {
        p.board[fromB] = other; // swapping a bench unit onto the board keeps the count
      } else p.bench[fromS] = other;
      p.bench[to.bench] = u;
    }
    this.changed();
    return true;
  }

  // ------------------------------------------------------------ draft
  private startDraft() {
    this.phase = 'draft';
    // bots draft first, on the main stream; the human's offers come from their own stream
    for (const p of this.players) {
      p.level = this.maxLevel;
      if (!p.isBot) continue;
      p.favs = this.rng.shuffle([...CLASS_IDS]).slice(0, 2);
      this.seatTeam(p, botDraft(this.mode, p.favs as ClassId[], this.rng));
    }
    this.me.level = this.maxLevel;
    this.draftRng = new Rng(hashString(`${this.seed}:draft`));
    this.draftOffer = makeDraftOffer(this.mode, 0, this.drafted, this.draftRng);
  }

  /** take card `i` of the current offer; after the last pick the team takes the field and round 1 begins */
  draftPick(i: number) {
    const o = this.draftOffer;
    if (this.phase !== 'draft' || !o || !o.cards[i]) return;
    this.drafted.push(...o.cards[i].units.map((u) => ({ ...u })));
    if (o.pick + 1 < DRAFT_PICKS) this.draftOffer = makeDraftOffer(this.mode, o.pick + 1, this.drafted, this.draftRng!);
    else {
      this.draftOffer = null;
      this.seatTeam(this.me, this.drafted);
      this.startRound();
    }
    this.changed();
  }

  get draftDone() {
    return this.isDraft && this.phase !== 'draft';
  }

  private seatTeam(p: Player, team: DraftUnit[]) {
    p.board.fill(null);
    p.bench.fill(null);
    team.forEach((d, i) => { p.board[i] = { uid: this.uidSeq++, hero: d.hero, star: d.star, augments: [] }; });
    arrange(this, p); // melee to the front, ranged behind
  }

  // ------------------------------------------------------------ rounds
  startRound() {
    this.round++;
    this.phase = 'plan';
    this.battle = null;
    if (this.isDraft) {
      // no economy: teams are fixed, bots just re-form their line
      for (const p of this.players) if (p.isBot && p.alive) arrange(this, p);
      this.changed();
      return;
    }
    for (const p of this.players) {
      if (!p.alive) continue;
      if (this.round === 1) p.gold = 4;
      else {
        p.gold += 5 + this.interest(p) + this.streakBonus(p) + (p.lastResult === 'win' ? 1 : 0);
        this.addXp(p, 2);
      }
      if (!p.locked || this.round === 1) this.rollShop(p);
      p.locked = false;
    }
    // bots shop and place
    for (const p of this.players) if (p.isBot && p.alive) botPlan(this, p);
    this.changed();
  }

  /** auto-fill the board from the bench if the player is under the cap (so a forgotten placement isn't a free loss) */
  autoFill(p: Player) {
    while (this.boardCount(p) < p.level) {
      const u = p.bench.find(Boolean);
      if (!u) break;
      // frontmost free cell for melee, back for ranged
      const ranged = HEROES[u.hero].stats.range > 1;
      const order = ranged ? [3, 2, 1, 0] : [0, 1, 2, 3];
      let placed = false;
      for (const r of order) {
        for (const c of [3, 2, 4, 1, 5, 0, 6]) {
          const i = r * COLS + c;
          if (!p.board[i]) { p.board[i] = u; p.bench[p.bench.indexOf(u)] = null; placed = true; break; }
        }
        if (placed) break;
      }
      if (!placed) break;
    }
  }

  specsFor(a: Player, b: Player): UnitSpec[] {
    const specs: UnitSpec[] = [];
    let uid = 1;
    const add = (p: Player, team: 0 | 1) => {
      p.board.forEach((u, i) => {
        if (!u) return;
        const col = i % COLS, row = 4 + Math.floor(i / COLS);
        const c = team === 0 ? { col, row } : mirror({ col, row });
        specs.push({ uid: uid++, hero: u.hero, star: u.star, team, col: c.col, row: c.row, augments: u.augments });
      });
    };
    add(a, 0);
    add(b, 1);
    return specs;
  }

  /** pair players and start this round's battles; the human's battle is returned for live viewing */
  startBattles() {
    this.autoFill(this.me);
    const alive = this.players.filter((p) => p.alive);
    const order = this.rng.shuffle(alive.map((p) => p.id));
    // avoid repeating last opponent for the human when possible
    const pairs: [number, number][] = [];
    while (order.length >= 2) {
      const a = order.shift()!;
      let j = 0;
      if (this.players[a].lastOpp === order[0] && order.length > 1) j = 1;
      const b = order.splice(j, 1)[0];
      pairs.push([a, b]);
    }
    if (order.length === 1) {
      // ghost: fights a copy of a random other player
      const a = order[0];
      const others = alive.filter((p) => p.id !== a);
      pairs.push([a, -1 - this.rng.pick(others).id]);
    }
    this.pendingPairs = pairs;
    const mine = pairs.find(([a, b]) => a === 0 || b === 0)!;
    const oppId = mine[0] === 0 ? mine[1] : mine[0];
    const opp = this.players[oppId < 0 ? -1 - oppId : oppId];
    this.battleOpp = opp.id;
    this.battle = new Battle(this.specsFor(this.me, opp), hashString(`${this.seed}:${this.round}:0`));
    this.phase = 'battle';
    this.changed();
    return this.battle;
  }
  private pendingPairs: [number, number][] = [];

  /** call when the human's battle has ended: resolve everything else, apply damage */
  finishBattles() {
    const results: { a: Player; b: Player | null; winner: 0 | 1 | -1; survivors: number; ghost: boolean }[] = [];
    for (const [ia, ib] of this.pendingPairs) {
      const ghost = ib < 0;
      const a = this.players[ia], b = this.players[ghost ? -1 - ib : ib];
      let battle: Battle;
      if ((ia === 0 || ib === 0) && this.battle) {
        battle = this.battle;
        battle.runToEnd();
        // orient: battle was built as me (team 0) vs opp
        const meIsA = ia === 0;
        const w = battle.winner as 0 | 1 | -1;
        const survivors = battle.units.filter((u) => u.alive && u.team === w).reduce((s, u) => s + u.star, 0);
        const winner = w === -1 ? -1 : meIsA ? w : ((1 - w) as 0 | 1);
        results.push({ a, b, winner, survivors, ghost });
      } else {
        battle = new Battle(this.specsFor(a, b), hashString(`${this.seed}:${this.round}:${ia}`));
        const w = battle.runToEnd() as 0 | 1 | -1;
        const survivors = battle.units.filter((u) => u.alive && u.team === w).reduce((s, u) => s + u.star, 0);
        results.push({ a, b, winner: w, survivors, ghost });
      }
    }
    const base = Math.min(16, 1 + Math.floor(this.round / 3) * 2);
    const slotScale = 5 / this.maxLevel;
    for (const r of results) {
      const dmg = base + Math.ceil(r.survivors * slotScale);
      const apply = (p: Player, res: 'win' | 'loss' | 'draw', opp: Player | null) => {
        p.lastResult = res;
        p.lastOpp = opp?.id ?? -1;
        p.lastDamage = res === 'win' ? 0 : res === 'draw' ? Math.ceil(dmg / 2) : dmg;
        p.hp -= p.lastDamage;
        p.streak = res === 'win' ? Math.max(1, p.streak + 1) : res === 'loss' ? Math.min(-1, p.streak - 1) : 0;
      };
      if (r.winner === -1) {
        apply(r.a, 'draw', r.b);
        if (!r.ghost && r.b) apply(r.b, 'draw', r.a);
      } else {
        const aWon = r.winner === 0;
        apply(r.a, aWon ? 'win' : 'loss', r.b);
        if (!r.ghost && r.b) apply(r.b, aWon ? 'loss' : 'win', r.a);
      }
    }
    // eliminations
    const aliveBefore = this.players.filter((p) => p.alive).length;
    const dying = this.players.filter((p) => p.alive && p.hp <= 0).sort((a, b) => a.hp - b.hp);
    let place = aliveBefore;
    for (const p of dying) {
      p.alive = false;
      p.place = place--;
      p.hp = 0;
      // return their units to the pool
      for (const u of this.units(p)) this.pool[u.hero] += u.star === 1 ? 1 : u.star === 2 ? 3 : 9;
      for (const h of p.shop) if (h) this.pool[h]++;
      p.board.fill(null);
      p.bench.fill(null);
      p.shop.fill(null);
    }
    const left = this.players.filter((p) => p.alive);
    if (left.length <= 1 || !this.me.alive) {
      if (left.length === 1) left[0].place = 1;
      this.phase = 'over';
    } else this.phase = 'result';
    this.changed();
  }

  // ------------------------------------------------------------ augments
  augmentTierWeights(): Record<AugTier, number> {
    const r = this.round;
    if (r <= 2) return { bronze: 70, silver: 30, gold: 0, prismatic: 0, legendary: 0 };
    if (r <= 5) return { bronze: 30, silver: 42, gold: 24, prismatic: 3, legendary: 1 };
    if (r <= 9) return { bronze: 8, silver: 30, gold: 40, prismatic: 15, legendary: 7 };
    if (r <= 14) return { bronze: 0, silver: 18, gold: 40, prismatic: 26, legendary: 16 };
    return { bronze: 0, silver: 8, gold: 34, prismatic: 32, legendary: 26 };
  }

  /** special rounds with a guaranteed tier for all three cards */
  fixedTier(): { tier: AugTier; label: string } | null {
    if (this.round === 4) return { tier: 'gold', label: 'Golden Offering' };
    if (this.round === 8) return { tier: 'legendary', label: 'Legendary Ascension' };
    if (this.round === 12) return { tier: 'prismatic', label: 'Prismatic Rift' };
    if (this.round === 16) return { tier: 'legendary', label: 'Legendary Ascension' };
    return null;
  }

  /**
   * One tier for the whole offer, so the pick is a real choice between three cards of equal weight
   * (a mixed hand always made the top-tier card the obvious pick). The tier is drawn as the best of
   * three draws from the round's weights, which keeps the power curve of the old mixed hands.
   */
  private rollTier(): AugTier {
    const w = this.augmentTierWeights();
    const tiers = Object.keys(w) as AugTier[];
    const tot = Object.values(w).reduce((a, b) => a + b, 0);
    let cum = 0, prev = 0;
    let r = this.rng.next();
    for (const t of tiers) {
      cum += w[t] / tot;
      const p = cum ** 3 - prev ** 3;
      prev = cum;
      r -= p;
      if (r < 0 && w[t] > 0) return t;
    }
    return [...tiers].reverse().find((t) => w[t] > 0) ?? 'bronze';
  }

  private rollAug(tier: AugTier, exclude: string[]): string {
    const pool = AUG_LIST.filter((a) => a.tier === tier && !exclude.includes(a.id));
    return (pool.length ? this.rng.pick(pool) : this.rng.pick(AUG_LIST.filter((a) => a.tier === tier))).id;
  }

  makeOffer(): AugOffer {
    const fixed = this.fixedTier();
    const ids: string[] = [];
    const tier = fixed?.tier ?? this.rollTier();
    const cards = [0, 1, 2].map(() => {
      const t = tier;
      const id = this.rollAug(t, ids);
      ids.push(id);
      return { id, rerolled: false };
    });
    // sort by tier rank so the best card is on the right
    const rank = { bronze: 0, silver: 1, gold: 2, prismatic: 3, legendary: 4 };
    cards.sort((a, b) => rank[AUGS[a.id].tier] - rank[AUGS[b.id].tier]);
    return { tier: fixed?.tier ?? AUGS[cards[2].id].tier, cards, label: fixed?.label ?? 'Choose an Augment' };
  }

  /** draft mode: every odd round's offer carries an Ascension card (+1 star) while someone can still rise */
  ascensionRound(p: Player) {
    return this.isDraft && this.round % 2 === 1 && this.units(p).some((u) => u.star < 3);
  }

  beginAugment() {
    this.offer = this.makeOffer();
    if (this.ascensionRound(this.me)) this.offer.cards[0] = { id: ASCENSION, rerolled: false };
    this.phase = 'augment';
    // bots pick now
    for (const p of this.players) {
      if (!p.isBot || !p.alive) continue;
      if (this.ascensionRound(p) && this.rng.chance(0.55)) {
        const favs = p.favs ?? [];
        const up = this.units(p).filter((u) => u.star < 3)
          .sort((a, b) => HEROES[b.hero].cost * (1 + HEROES[b.hero].classes.filter((c) => favs.includes(c)).length * 0.3) - HEROES[a.hero].cost * (1 + HEROES[a.hero].classes.filter((c) => favs.includes(c)).length * 0.3))[0];
        if (up) { up.star++; continue; }
      }
      const o = this.makeOffer();
      const pick = o.cards[2].id;
      const tgt = botAugmentTarget(this, p);
      if (tgt) tgt.augments.push(pick);
    }
    this.changed();
  }

  rerollCard(i: number) {
    if (!this.offer) return;
    const c = this.offer.cards[i];
    if (c.rerolled) return;
    const tier = AUGS[c.id].tier;
    c.id = this.rollAug(tier, this.offer.cards.map((x) => x.id));
    c.rerolled = true;
    this.changed();
  }

  applyAugment(cardIdx: number, unit: UnitInst) {
    if (!this.offer) return;
    const id = this.offer.cards[cardIdx].id;
    if (id === ASCENSION) {
      if (unit.star < 3) {
        unit.star++;
        this.fusions.push({ uid: unit.uid, star: unit.star, hero: unit.hero, t: performance.now?.() ?? 0 });
      }
    } else unit.augments.push(id);
    this.offer = null;
    this.startRound();
  }

  /** skip if you have no heroes at all */
  skipAugment() {
    this.offer = null;
    this.startRound();
  }

  // ------------------------------------------------------------ queries
  classCountsOf(p: Player) {
    return classCounts(p.board.filter((u): u is UnitInst => !!u));
  }
  standings() {
    return [...this.players].sort((a, b) => (b.alive ? 1 : 0) - (a.alive ? 1 : 0) || b.hp - a.hp || a.place - b.place);
  }
}
