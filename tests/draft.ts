// Draft mode: whole runs where the human drafts the first card, takes Ascension when offered; checks teams, stars, termination.
import { Game } from '../src/game/game';
import { ASCENSION, DRAFT_PICKS, teamSize } from '../src/game/draft';
import { HEROES } from '../src/data/heroes';
for (const mode of ['5v5', '10v10'] as const) {
  for (let s = 1; s <= 6; s++) {
    const g = new Game(mode, s, 'You', 'draft');
    if (g.phase !== 'draft') throw new Error('should start in draft');
    for (let k = 0; k < DRAFT_PICKS; k++) {
      const o = g.draftOffer!;
      if (o.cards.length !== 3) throw new Error('3 cards');
      if (mode === '5v5') {
        const hs = o.cards.map((c) => c.units[0].hero);
        if (new Set(hs).size !== 3) throw new Error('dupe in offer');
        for (const h of hs) if (g.drafted.some((d) => d.hero === h)) throw new Error('offered an owned hero');
      }
      g.draftPick(k % 3);
    }
    if ((g.phase as string) !== 'plan' || g.round !== 1) throw new Error('should be in round 1 plan');
    for (const p of g.players) {
      if (g.boardCount(p) !== teamSize(mode)) throw new Error(`player ${p.id} has ${g.boardCount(p)} on board`);
      if (p.shop.some(Boolean) || p.gold) throw new Error('no shop in draft');
    }
    let rounds = 0, asc = 0;
    while ((g.phase as string) !== 'over' && rounds < 60) {
      g.startBattles();
      g.finishBattles();
      if ((g.phase as string) === 'over') break;
      g.beginAugment();
      const o = g.offer!;
      const ai = o.cards.findIndex((c) => c.id === ASCENSION);
      const u = g.units(g.me).find((x) => x.star < 3) ?? g.units(g.me)[0];
      if (ai >= 0 && u) { g.applyAugment(ai, u); asc++; }
      else if (u) g.applyAugment(2, u);
      else g.skipAugment();
      if ((g.phase as string) === 'plan' && g.me.alive && g.boardCount(g.me) !== teamSize(mode)) throw new Error('team shrank');
      rounds++;
    }
    const stars = g.players.map((p) => g.units(p).reduce((a, u) => a + u.star, 0));
    console.log(mode, 'seed', s, 'rounds', g.round, 'place', g.me.place || 1, 'ascensions', asc, 'team', g.drafted.map((d) => HEROES[d.hero].name + '★' + d.star).join(' '), 'hp', g.players.map((p) => p.hp).join(','), 'stars', stars.join(','));
  }
}
