// Balance harness: equal-budget 5v5 battles. Prints per-hero win rate, damage share, casts and specials.
// npx tsx tools/balance/heroes.ts [battles=3000] [size=5]
import { Battle, type UnitSpec } from '../../src/sim/battle';
import { HERO_IDS, HEROES, type HeroId } from '../../src/data/heroes';
import { Rng } from '../../src/sim/rng';

const N = +(process.argv[2] ?? 3000), SIZE = +(process.argv[3] ?? 5);
const rng = new Rng(1234);
const val = (h: HeroId, s: number) => HEROES[h].cost * (s === 2 ? 3 : 1);
type Pick = { hero: HeroId; star: number };
const pickTeam = (): Pick[] => {
  const used = new Set<HeroId>();
  const t: Pick[] = [];
  while (t.length < SIZE) {
    const h = rng.pick(HERO_IDS);
    if (used.has(h)) continue;
    used.add(h);
    t.push({ hero: h, star: rng.chance(0.35) ? 2 : 1 });
  }
  return t;
};
const budget = (t: Pick[]) => t.reduce((s, p) => s + val(p.hero, p.star), 0);
const place = (t: Pick[], team: 0 | 1, uid0: number): UnitSpec[] => {
  const cols = [0, 1, 2, 3, 4, 5, 6].sort(() => rng.next() - 0.5);
  let fi = 0, bi = 0;
  return t.map((p, i) => {
    const melee = HEROES[p.hero].stats.range <= 1;
    const r = melee ? (team === 0 ? 4 : 3) : (team === 0 ? 6 : 1);
    const col = melee ? cols[fi++ % 7] : cols[(6 - bi++) % 7];
    return { uid: uid0 + i, hero: p.hero, star: p.star, team, col, row: r + (melee ? 0 : (fi + bi) % 2 ? 0 : (team === 0 ? 1 : -1)), augments: [] };
  });
};
interface S { n: number; w: number; dmg: number; share: number; casts: number; specials: number; firstCast: number; fcN: number; alive: number }
const st: Record<string, S> = {};
let draws = 0, ticks = 0;
const t0 = Date.now();
for (let g = 0; g < N; g++) {
  const A = pickTeam();
  let B = pickTeam();
  for (let k = 0; k < 400 && Math.abs(budget(B) - budget(A)) > 1; k++) B = pickTeam();
  const specs = [...place(A, 0, 1), ...place(B, 1, 100)];
  const b = new Battle(specs, g * 7 + 1);
  const casts: Record<number, number> = {}, first: Record<number, number> = {}, sp: Record<number, number> = {};
  const w = b.runToEnd();
  for (const e of b.events) if (e.type === 'act') {
    if (e.slot === 'cast') { casts[e.u] = (casts[e.u] ?? 0) + 1; first[e.u] ??= e.t; }
    if (e.slot === 'special') sp[e.u] = (sp[e.u] ?? 0) + 1;
  }
  ticks += b.tick;
  if (w === -1) draws++;
  const tot = [0, 0];
  for (const u of b.units) tot[u.team] += u.dmgDealt;
  for (const u of b.units) {
    const s = (st[u.hero] ??= { n: 0, w: 0, dmg: 0, share: 0, casts: 0, specials: 0, firstCast: 0, fcN: 0, alive: 0 });
    s.n++;
    if (u.team === w) s.w++;
    else if (w === -1) s.w += 0.5;
    s.dmg += u.dmgDealt / val(u.hero, u.star);
    s.share += u.dmgDealt / Math.max(1, tot[u.team]);
    s.casts += casts[u.uid] ?? 0;
    s.specials += sp[u.uid] ?? 0;
    if (first[u.uid] !== undefined) { s.firstCast += first[u.uid] / 30; s.fcN++; }
    if (u.alive) s.alive++;
  }
}
console.log(`${N} battles ${SIZE}v${SIZE}, ${draws} draws, avg ${(ticks / N / 30).toFixed(1)}s, ${((Date.now() - t0) / 1000).toFixed(0)}s`);
console.log('hero      cost  win%  dmg/val share casts spec 1stCast alive%');
for (const [h, s] of Object.entries(st).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n))
  console.log(h.padEnd(9), String(HEROES[h as HeroId].cost).padStart(3), (s.w / s.n * 100).toFixed(1).padStart(6), (s.dmg / s.n).toFixed(0).padStart(7), (s.share / s.n * 100).toFixed(0).padStart(5) + '%', (s.casts / s.n).toFixed(2).padStart(5), (s.specials / s.n).toFixed(2).padStart(4), (s.fcN ? s.firstCast / s.fcN : 0).toFixed(1).padStart(7), (s.alive / s.n * 100).toFixed(0).padStart(5));
