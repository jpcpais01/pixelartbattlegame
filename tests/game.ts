// Simulate whole runs where the human plays like a bot; checks economy/fusion/rounds terminate.
import { Game } from '../src/game/game';
import { botPlan } from '../src/game/bots';
for (const mode of ['5v5', '10v10'] as const) {
  for (let s = 1; s <= 6; s++) {
    const g = new Game(mode, s);
    let rounds = 0, maxStar = 1, legs = 0;
    while (g.phase !== 'over' && rounds < 60) {
      botPlan(g, g.me);
      g.startBattles();
      g.finishBattles();
      if ((g.phase as string) === 'over') break;
      g.beginAugment();
      const o = g.offer!;
      const pick = o.cards[2].id;
      if (pick && ['heavensVerdict','dragonCovenant','blackSun','myriadEdge','starfall','phoenix','chrono','leviathan'].includes(pick)) legs++;
      const u = g.units(g.me)[0];
      if (u) g.applyAugment(2, u); else g.skipAugment();
      rounds++;
      for (const p of g.players) for (const u of g.units(p)) maxStar = Math.max(maxStar, u.star);
    }
    const me = g.me;
    console.log(mode, 'seed', s, 'rounds', g.round, 'place', me.place || 1, 'lvl', me.level, 'maxStar', maxStar, 'legendary offers', legs, 'hp', g.players.map((p) => p.hp).join(','));
  }
}
