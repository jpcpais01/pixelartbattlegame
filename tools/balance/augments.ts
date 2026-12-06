// Augment balance: in equal-budget 5v5 battles one random hero of team 0 gets the augment.
// Prints team-0 win rate per augment (baseline ~50%), grouped by tier.
// npx tsx tools/balance/augments.ts [battles per augment=600] [filter]
import { Battle, type UnitSpec } from '../../src/sim/battle';
import { HERO_IDS, HEROES, type HeroId } from '../../src/data/heroes';
import { AUG_LIST } from '../../src/data/augments';
import { Rng } from '../../src/sim/rng';

const N = +(process.argv[2] ?? 600), only = process.argv[3];
const SIZE = 5;
const val = (h: HeroId, s: number) => HEROES[h].cost * (s === 2 ? 3 : 1);
type Pick = { hero: HeroId; star: number };
function run(aug: string | null, seed: number) {
  const rng = new Rng(seed);
  let w = 0;
  for (let g = 0; g < N; g++) {
    const pickTeam = (): Pick[] => {
      const used = new Set<HeroId>(); const t: Pick[] = [];
      while (t.length < SIZE) { const h = rng.pick(HERO_IDS); if (used.has(h)) continue; used.add(h); t.push({ hero: h, star: rng.chance(0.35) ? 2 : 1 }); }
      return t;
    };
    const budget = (t: Pick[]) => t.reduce((s, p) => s + val(p.hero, p.star), 0);
    const A = pickTeam();
    let B = pickTeam();
    for (let k = 0; k < 400 && Math.abs(budget(B) - budget(A)) > 1; k++) B = pickTeam();
    const holder = rng.int(SIZE);
    const place = (t: Pick[], team: 0 | 1, uid0: number): UnitSpec[] => {
      const cols = [0, 1, 2, 3, 4, 5, 6].sort(() => rng.next() - 0.5);
      let fi = 0, bi = 0;
      return t.map((p, i) => {
        const melee = HEROES[p.hero].stats.range <= 1;
        const row = melee ? (team === 0 ? 4 : 3) : (team === 0 ? 6 : 1);
        const col = melee ? cols[fi++ % 7] : cols[(6 - bi++) % 7];
        return { uid: uid0 + i, hero: p.hero, star: p.star, team, col, row, augments: team === 0 && i === holder && aug ? [aug] : [] };
      });
    };
    const b = new Battle([...place(A, 0, 1), ...place(B, 1, 100)], seed * 1000 + g);
    const r = b.runToEnd();
    w += r === 0 ? 1 : r === -1 ? 0.5 : 0;
  }
  return (w / N) * 100;
}
console.log('baseline', run(null, 99).toFixed(1));
let tier = '';
for (const a of AUG_LIST) {
  if (only && !only.split(',').includes(a.id) && only !== a.tier) continue;
  if (a.tier !== tier) { tier = a.tier; console.log('--', tier); }
  console.log(a.id.padEnd(16), run(a.id, 99).toFixed(1));
}
