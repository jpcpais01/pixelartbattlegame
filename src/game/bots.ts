/** Bot opponents: a simple but sensible economy, synergy-seeking shop and formation logic. */
import { HEROES, type HeroId } from '../data/heroes';
import { CLASS_IDS } from '../data/classes';
import { COLS } from '../sim/hex';
import type { Game, Player, UnitInst } from './game';

function power(u: UnitInst, favs: string[]) {
  const d = HEROES[u.hero];
  const fav = d.classes.filter((c) => favs.includes(c)).length;
  return d.cost * Math.pow(u.star, 1.9) * (1 + fav * 0.35) + u.augments.length * 0.6;
}

export function botPlan(g: Game, p: Player) {
  if (!p.favs) p.favs = g.rng.shuffle([...CLASS_IDS]).slice(0, 2);
  const favs = p.favs;
  const ratio = g.mode === '5v5' ? 0.45 : 0.62;
  const targetLevel = Math.min(g.maxLevel, 1 + Math.floor(g.round * ratio));
  const reserve = g.round > 5 ? 20 : g.round > 2 ? 8 : 0;
  // level
  while (p.level < targetLevel && p.gold >= 4 + Math.min(reserve, 10)) g.buyXp(p);
  // buy loop, with a few rerolls when rich
  let rerolls = p.gold > 44 ? 3 : p.hp < 40 && p.gold > 10 ? 2 : 0;
  for (let pass = 0; pass < 6; pass++) {
    let bought = false;
    const owned = g.units(p);
    const order = p.shop.map((h, i) => ({ h, i })).filter((x) => x.h) as { h: HeroId; i: number }[];
    order.sort((a, b) => score(b.h) - score(a.h));
    for (const { h, i } of order) {
      const s = score(h);
      if (s < 1.2 && p.gold < 30) continue;
      if (p.gold - HEROES[h].cost < (s > 3 ? 0 : reserve)) continue;
      if (g.buy(p, i)) bought = true;
    }
    function score(h: HeroId) {
      const d = HEROES[h];
      const copies = owned.filter((u) => u.hero === h && u.star < 3).length;
      const fav = d.classes.filter((c) => favs.includes(c)).length;
      return copies * 1.6 + fav * 1.0 + d.cost * 0.15 + (g.boardCount(p) < p.level ? 1 : 0);
    }
    if (!bought) {
      if (rerolls > 0 && p.gold >= 2 + reserve) {
        rerolls--;
        g.reroll(p);
      } else break;
    }
    // bench pressure: sell the weakest loner
    if (p.bench.every(Boolean)) {
      const all = g.units(p);
      const loners = p.bench.filter((u): u is UnitInst => !!u && all.filter((o) => o.hero === u.hero).length === 1);
      loners.sort((a, b) => power(a, favs) - power(b, favs));
      if (loners[0]) g.sell(p, loners[0]);
    }
  }
  arrange(g, p);
}

/** pick the strongest units up to the level cap and form a line: melee front, ranged back */
export function arrange(g: Game, p: Player) {
  const favs = p.favs ?? [];
  const all = g.units(p).sort((a, b) => power(b, favs) - power(a, favs));
  const chosen = all.slice(0, p.level);
  const rest = all.slice(p.level);
  p.board.fill(null);
  p.bench.fill(null);
  rest.forEach((u, i) => { if (i < p.bench.length) p.bench[i] = u; });
  const melee = chosen.filter((u) => HEROES[u.hero].stats.range <= 1).sort((a, b) => Number(HEROES[b.hero].classes.includes('ironclad')) - Number(HEROES[a.hero].classes.includes('ironclad')));
  const ranged = chosen.filter((u) => HEROES[u.hero].stats.range > 1);
  const colsOrder = [3, 2, 4, 1, 5, 0, 6];
  const place = (list: UnitInst[], rows: number[]) => {
    for (const u of list) {
      let ok = false;
      for (const r of rows) {
        for (const c of colsOrder) {
          const i = r * COLS + c;
          if (!p.board[i]) { p.board[i] = u; ok = true; break; }
        }
        if (ok) break;
      }
    }
  };
  place(melee, [0, 1, 2, 3]);
  place(ranged, [3, 2, 1, 0]);
}

export function botAugmentTarget(g: Game, p: Player): UnitInst | null {
  const favs = p.favs ?? [];
  const on = p.board.filter((u): u is UnitInst => !!u);
  const pool = on.length ? on : g.units(p);
  return pool.sort((a, b) => power(b, favs) - power(a, favs))[0] ?? null;
}
