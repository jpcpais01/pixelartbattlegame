// Headless sim checks: random battles run to completion without errors; prints win rates and stats.
import { Battle, type UnitSpec } from '../src/sim/battle';
import { HERO_IDS, HEROES } from '../src/data/heroes';
import { AUG_LIST } from '../src/data/augments';
import { Rng } from '../src/sim/rng';

const rng = new Rng(42);
const wins: Record<string, [number, number]> = {};
let total = 0, draws = 0, ticks = 0;
const t0 = Date.now();
for (let g = 0; g < 400; g++) {
  const specs: UnitSpec[] = [];
  let uid = 1;
  const n = 1 + rng.int(10);
  for (const team of [0, 1] as const) {
    const used = new Set<number>();
    for (let i = 0; i < n; i++) {
      let k: number;
      do k = rng.int(28); while (used.has(k));
      used.add(k);
      const col = k % 7, row = team === 0 ? 4 + Math.floor(k / 7) : 3 - Math.floor(k / 7);
      const hero = rng.pick(HERO_IDS);
      const augs = g % 2 ? [rng.pick(AUG_LIST).id, rng.pick(AUG_LIST).id] : [];
      specs.push({ uid: uid++, hero, star: 1 + rng.int(2), team, col, row, augments: augs });
    }
  }
  const b = new Battle(specs, g);
  const w = b.runToEnd();
  ticks += b.tick;
  total++;
  if (w === -1) draws++;
  for (const u of b.units) {
    wins[u.hero] ??= [0, 0];
    wins[u.hero][1]++;
    if (u.team === w) wins[u.hero][0]++;
  }
  // sanity: no NaN
  for (const u of b.units) if (Number.isNaN(u.hp)) throw new Error('NaN hp ' + u.hero);
}
console.log(`${total} battles, ${draws} draws, avg ${(ticks / total / 30).toFixed(1)}s, ${Date.now() - t0}ms`);
for (const [h, [w, n]] of Object.entries(wins).sort((a, b) => b[1][0] / b[1][1] - a[1][0] / a[1][1])) console.log(h.padEnd(9), HEROES[h as keyof typeof HEROES].cost, (w / n * 100).toFixed(0) + '%');
// determinism
const mk = () => new Battle([{ uid: 1, hero: 'rook', star: 2, team: 0, col: 3, row: 6, augments: ['lanternNight'] }, { uid: 2, hero: 'halvard', star: 2, team: 0, col: 3, row: 4, augments: ['firstForge'] }, { uid: 3, hero: 'sable', star: 2, team: 1, col: 3, row: 1, augments: ['greatBell'] }, { uid: 4, hero: 'lumi', star: 1, team: 1, col: 1, row: 0, augments: ['drownedMoon'] }], 7);
const a = mk(), c = mk();
a.runToEnd(); c.runToEnd();
if (a.tick !== c.tick || a.events.length !== c.events.length) throw new Error('non-deterministic');
console.log('deterministic ok', a.tick, a.events.length);
