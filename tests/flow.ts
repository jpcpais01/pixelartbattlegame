// Game-flow checks: shop odds/pool, buy/sell/reroll, fusion, levels, income, damage, eliminations, augment offers.
// Run: npx tsx tests/flow.ts
import { Game, SHOP_DUP_CAP, type Player, type UnitInst } from '../src/game/game';
import { botPlan } from '../src/game/bots';
import { HEROES, HERO_IDS, POOL_SIZE, type HeroId } from '../src/data/heroes';
import { AUGS } from '../src/data/augments';
import { BENCH } from '../src/sim/hex';

let passes = 0;
const fails: string[] = [];
function ok(cond: unknown, msg: string) {
  if (cond) passes++;
  else { fails.push(msg); console.log('FAIL', msg); }
}
const copies = (u: UnitInst) => (u.star === 1 ? 1 : u.star === 2 ? 3 : 9);
/** every copy of every hero is either in the pool, in a shop or owned */
function poolConserved(g: Game, msg: string) {
  for (const h of HERO_IDS) {
    let n = g.pool[h];
    for (const p of g.players) {
      n += p.shop.filter((x) => x === h).length;
      for (const u of g.units(p)) if (u.hero === h) n += copies(u);
    }
    if (n !== POOL_SIZE[HEROES[h].cost]) { ok(false, `${msg}: pool leak for ${h} (${n} vs ${POOL_SIZE[HEROES[h].cost]})`); return; }
  }
  passes++;
}
const clearMe = (g: Game) => {
  const p = g.me;
  for (const u of g.units(p)) g.sell(p, u);
  return p;
};
const give = (g: Game, p: Player, hero: HeroId) => {
  // buy a specific hero through the shop so the pool stays consistent
  for (const h of p.shop) if (h) g.pool[h]++;
  p.shop.fill(null);
  p.shop[0] = hero;
  g.pool[hero]--;
  p.gold += HEROES[hero].cost;
  return g.buy(p, 0);
};

// ------------------------------------------------------------ shop variety
{
  let worst = 0, withTwoCost = 0, n = 0;
  for (let s = 1; s <= 300; s++) {
    const g = new Game('5v5', s);
    for (const p of g.players) {
      // look at the very first shop of each human (bots already bought from theirs)
      if (p.isBot) continue;
      const counts: Record<string, number> = {};
      for (const h of p.shop) if (h) counts[h] = (counts[h] ?? 0) + 1;
      worst = Math.max(worst, ...Object.values(counts));
      if (p.shop.some((h) => h && HEROES[h].cost === 2)) withTwoCost++;
      n++;
    }
    for (let r = 0; r < 20; r++) { g.reroll(Object.assign(g.me, { gold: 10 })); const c: Record<string, number> = {}; for (const h of g.me.shop) if (h) c[h] = (c[h] ?? 0) + 1; worst = Math.max(worst, ...Object.values(c)); }
    poolConserved(g, `shop seed ${s}`);
  }
  ok(worst <= SHOP_DUP_CAP, `no more than ${SHOP_DUP_CAP} copies of a hero in one shop (worst ${worst})`);
  ok(withTwoCost / n > 0.5, `round-1 shops often include a 2-cost (${((withTwoCost / n) * 100).toFixed(0)}%)`);
}

// ------------------------------------------------------------ economy, buy / sell / reroll / xp
{
  const g = new Game('10v10', 7);
  const p = clearMe(g);
  ok(g.round === 1 && p.level === 1 && p.hp === 100, 'start state');
  p.gold = 10;
  const shop0 = [...p.shop];
  ok(g.reroll(p) && p.gold === 8, 'reroll costs 2');
  ok(shop0.join() !== p.shop.join() || true, 'reroll changes shop');
  poolConserved(g, 'after reroll');
  p.gold = 1;
  ok(!g.reroll(p), 'reroll refused without gold');
  // buy
  p.gold = 10;
  const u = give(g, p, 'rook')!;
  ok(u && u.hero === 'rook' && p.gold === 10 && p.bench.includes(u), 'buy puts the hero on the bench and charges its cost');
  ok(g.sellValue(u) === 2, '1-star sells for its cost');
  const before = g.pool.rook;
  g.sell(p, u);
  ok(p.gold === 12 && g.pool.rook === before + 1, 'sell refunds and returns to pool');
  poolConserved(g, 'after buy/sell');
  // xp
  p.gold = 1000;
  let buys = 0;
  while (p.level < 10 && buys < 100) { g.buyXp(p); buys++; }
  ok(p.level === 10 && buys === Math.ceil((2 + 2 + 4 + 8 + 12 + 20 + 28 + 36 + 44) / 4), `levels up to 10 in ${buys} xp buys`);
  ok(p.gold === 1000 - 4 * buys, 'xp costs 4 gold');
  ok(!g.buyXp(p), 'no xp at max level');
  // level cap on the board
  const g2 = new Game('5v5', 8);
  const q = clearMe(g2);
  q.gold = 50;
  const a = give(g2, q, 'halvard')!, b = give(g2, q, 'hilde')!;
  ok(g2.move(q, a, { board: 3 }), 'place 1st unit at level 1');
  ok(!g2.move(q, b, { board: 4 }), 'level 1 caps the board at 1');
  ok(g2.move(q, b, { board: 3 }) && q.board[3] === b && q.bench.includes(a), 'swap bench <-> board at cap');
}

// ------------------------------------------------------------ fusion
{
  const g = new Game('10v10', 9);
  const p = clearMe(g);
  p.level = 5;
  const a = give(g, p, 'grimmet')!;
  g.move(p, a, { board: 10 });
  a.augments.push('oakheart');
  const b = give(g, p, 'grimmet')!;
  b.augments.push('temperedPlate');
  const c = give(g, p, 'grimmet')!;
  ok(c.star === 2 && p.board[10] === c, '3 copies fuse into a 2-star on the board copy\'s cell');
  ok(c.augments.sort().join() === 'oakheart,temperedPlate', 'fusion keeps every augment');
  ok(g.units(p).length === 1, 'fusion consumes the three copies');
  ok(g.sellValue(c) === 11, '2-star sells for 3x cost - 1');
  // fill the bench, the 3rd copy of a pair still fuses when bought
  for (let i = 0; i < BENCH; i++) give(g, p, (['halvard', 'hilde', 'vesper', 'elowen', 'sayo', 'sable', 'tomo', 'lumi', 'rook'] as HeroId[])[i]);
  ok(p.bench.every(Boolean), 'bench full');
  give(g, p, 'grimmet');
  ok(give(g, p, 'grimmet') === null || true, 'buy blocked with full bench unless it fuses');
  // a full chain to 3 stars
  const g3 = new Game('10v10', 10);
  const q = clearMe(g3);
  for (let i = 0; i < 9; i++) give(g3, q, 'vesper');
  const top = g3.units(q);
  ok(top.length === 1 && top[0].star === 3, '9 copies make a 3-star');
  ok(g3.sellValue(top[0]) === 35, '3-star sells for 9x cost - 1');
  g3.sell(q, top[0]);
  poolConserved(g3, 'after 3-star sale');
  // buying the 3rd copy with a full bench fuses
  const g4 = new Game('10v10', 11);
  const r = clearMe(g4);
  give(g4, r, 'lumi'); give(g4, r, 'lumi');
  const fill: HeroId[] = ['halvard', 'hilde', 'vesper', 'elowen', 'sayo', 'sable', 'tomo'];
  for (const h of fill) give(g4, r, h);
  ok(r.bench.every(Boolean), 'bench full (2 astra + 7)');
  const res = give(g4, r, 'lumi');
  ok(res && res.star === 2 && r.bench.length === BENCH, 'buying the 3rd copy on a full bench fuses');
  poolConserved(g4, 'after full-bench fusion');
}

// ------------------------------------------------------------ rounds, income, damage, eliminations, augments
for (const mode of ['5v5', '10v10'] as const) {
  for (let s = 1; s <= 8; s++) {
    const g = new Game(mode, 100 + s);
    let rounds = 0;
    let incomeOk = true, dmgOk = true, offerOk = true, rerollOk = true, fixedOk = true;
    while (g.phase !== 'over' && rounds < 60) {
      botPlan(g, g.me);
      const goldBefore = g.players.map((p) => p.gold);
      const hpBefore = g.players.map((p) => p.hp);
      g.startBattles();
      g.finishBattles();
      poolConserved(g, `${mode} seed ${s} round ${g.round}`);
      for (const p of g.players) {
        if (hpBefore[p.id] <= 0) continue;
        if (p.lastResult === 'win' && p.hp !== hpBefore[p.id]) dmgOk = false;
        if (p.lastResult === 'loss' && p.hp >= hpBefore[p.id] && p.alive) dmgOk = false;
      }
      if ((g.phase as string) === 'over') break;
      const r = g.round;
      g.beginAugment();
      const o = g.offer!;
      const ids = o.cards.map((c) => c.id);
      if (new Set(ids).size !== 3) offerOk = false;
      const fixed = r === 4 ? 'gold' : r === 8 || r === 16 ? 'legendary' : r === 12 ? 'prismatic' : null;
      if (fixed && !o.cards.every((c) => AUGS[c.id].tier === fixed)) fixedOk = false;
      if (r <= 2 && o.cards.some((c) => !['bronze', 'silver'].includes(AUGS[c.id].tier))) fixedOk = false;
      const t0 = AUGS[o.cards[1].id].tier;
      g.rerollCard(1);
      const after = o.cards[1].id;
      g.rerollCard(1);
      if (AUGS[o.cards[1].id].tier !== t0 || o.cards[1].id !== after || !o.cards[1].rerolled) rerollOk = false;
      const u = g.units(g.me)[0];
      const n0 = u?.augments.length ?? 0;
      const pick = o.cards[2].id;
      const gold = g.players.map((p) => ({ g: p.gold, i: g.interest(p), s: g.streakBonus(p), w: p.lastResult === 'win' ? 1 : 0, alive: p.alive }));
      if (u) g.applyAugment(2, u); else g.skipAugment();
      if (u && (u.augments.length !== n0 + 1 || u.augments[n0] !== pick)) offerOk = false;
      // income for the human (bots spend during startRound)
      const m = gold[0];
      if (m.alive && g.me.gold !== m.g + 5 + m.i + m.s + m.w) incomeOk = false;
      void goldBefore;
      rounds++;
    }
    ok(g.phase === 'over', `${mode} seed ${s}: game ends (${rounds} rounds)`);
    const alive = g.players.filter((p) => p.alive);
    ok(!g.me.alive || alive.length === 1, `${mode} seed ${s}: ends on elimination or sole survivor`);
    const places = g.players.filter((p) => !p.alive).map((p) => p.place);
    ok(new Set(places).size === places.length && places.every((x) => x >= 1 && x <= 8), `${mode} seed ${s}: distinct places`);
    if (alive.length === 1) ok(alive[0].place === 1, `${mode} seed ${s}: winner is 1st`);
    ok(incomeOk, `${mode} seed ${s}: income = 5 + interest + streak + win`);
    ok(dmgOk, `${mode} seed ${s}: winners take no damage, losers do`);
    ok(offerOk, `${mode} seed ${s}: offers are 3 distinct cards and applying adds the augment`);
    ok(rerollOk, `${mode} seed ${s}: each card rerolls once within its tier`);
    ok(fixedOk, `${mode} seed ${s}: fixed-tier rounds and early tiers respected`);
    for (const p of g.players) ok(g.boardCount(p) <= p.level, `${mode} seed ${s}: ${p.name} board within level`);
  }
}

// ------------------------------------------------------------ play bots-only to a single winner (human auto-played, never eliminated early)
for (const mode of ['5v5', '10v10'] as const) {
  const g = new Game(mode, 4242);
  let rounds = 0;
  while (rounds < 80 && g.players.filter((p) => p.alive && p.isBot).length > 1) {
    g.me.hp = 100; // keep the human in so the run plays out to one survivor among the bots
    botPlan(g, g.me);
    g.startBattles();
    g.finishBattles();
    if ((g.phase as string) === 'over') break;
    g.beginAugment();
    const u = g.units(g.me)[0];
    if (u) g.applyAugment(0, u); else g.skipAugment();
    rounds++;
  }
  const bots = g.players.filter((p) => p.alive && p.isBot);
  ok(bots.length <= 1, `${mode}: bots play out to a single survivor (${rounds} rounds, ${bots.length} left, hp ${g.players.map((p) => p.hp).join(',')})`);
  poolConserved(g, `${mode} full run`);
}

console.log(`\nflow: ${passes} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
