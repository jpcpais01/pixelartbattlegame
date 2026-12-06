// Gameplay audit: every augment, class tier and hero kit does what its card says.
// Run: npx tsx tests/audit.ts
import { Battle, LEG_GAP, type Unit, type UnitSpec, type SimEvent } from '../src/sim/battle';
import { HEROES, type HeroId } from '../src/data/heroes';
import { AUG_LIST } from '../src/data/augments';
import { hexDist, neighbors, hexX, hexZ, COLS, ROWS } from '../src/sim/hex';
import { spotBeside } from '../src/sim/kits/util';

let passes = 0;
const fails: string[] = [];
function ok(cond: unknown, msg: string) {
  if (cond) passes++;
  else { fails.push(msg); console.log('FAIL', msg); }
}
const near = (a: number, b: number, tol: number, msg: string) => ok(Math.abs(a - b) <= tol, `${msg} (got ${a.toFixed(2)}, want ${b.toFixed(2)})`);

type S = { hero: HeroId; team?: 0 | 1; col: number; row: number; star?: number; augments?: string[] };
function battle(list: S[], seed = 1) {
  const specs: UnitSpec[] = list.map((s, i) => ({ uid: i + 1, hero: s.hero, star: s.star ?? 1, team: s.team ?? 0, col: s.col, row: s.row, augments: s.augments ?? [] }));
  return new Battle(specs, seed);
}
const U = (b: Battle, uid: number) => b.byId.get(uid)!;
const run = (b: Battle, n: number) => { for (let i = 0; i < n && b.winner === null; i++) b.step(); };
type Ev<T extends SimEvent['type']> = Extract<SimEvent, { type: T }>;
const dmgEv = (b: Battle, f: (e: Ev<'dmg'>) => boolean = () => true) => b.events.filter((e): e is Ev<'dmg'> => e.type === 'dmg' && f(e));
const fxEv = (b: Battle, name: string) => b.events.filter((e): e is Ev<'fx'> => e.type === 'fx' && e.name === name);
const legEv = (b: Battle) => b.events.filter((e): e is Ev<'legendary'> => e.type === 'legendary');
/** fill mana and step until the hero's ability fires (onCast) */
function castNow(b: Battle, u: Unit, max = 120) {
  let fired = false;
  u.onCast.push(() => { fired = true; });
  u.mana = u.stat('mana');
  for (let i = 0; i < max && !fired && b.winner === null; i++) b.step();
  return fired;
}
function specialNow(b: Battle, u: Unit, max = 150) {
  const before = b.events.length;
  u.special = 100;
  for (let i = 0; i < max && b.winner === null; i++) {
    b.step();
    const a = b.events.slice(before).find((e): e is Ev<'act'> => e.type === 'act' && e.u === u.uid && e.slot === 'special');
    if (a && b.tick >= a.impact) return true;
  }
  return false;
}
/** a far-away enemy so the battle doesn't end */
const FAR: S = { hero: 'halvard', team: 1, col: 6, row: 0 };
/** baseline: hero alone + far enemy, optional augments */
const solo = (hero: HeroId, augments: string[] = [], star = 1) => battle([{ hero, col: 0, row: 7, star, augments }, FAR]);

// ====================================================================== geometry (flat-top odd-q)
{
  for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++)
    for (const n of neighbors(c, r)) {
      ok(hexDist(c, r, n.col, n.row) === 1, `neighbour dist 1 ${c},${r}->${n.col},${n.row}`);
      const d = Math.hypot(hexX(c, r) - hexX(n.col, n.row), hexZ(c, r) - hexZ(n.col, n.row));
      ok(Math.abs(d - 1.1) < 1e-6, `neighbour world distance ${c},${r}->${n.col},${n.row} = ${d}`);
    }
  // spotBeside(behind) puts the charger on the far side of the target
  const b = battle([{ hero: 'halvard', col: 3, row: 6 }, { hero: 'hilde', team: 1, col: 3, row: 3 }]);
  const t = U(b, 2);
  const c = spotBeside(b, t, U(b, 1), true);
  ok(Math.abs(c.x - t.x) < 0.05 && c.z < t.z, `spotBeside behind = straight behind (${c.x.toFixed(2)},${c.z.toFixed(2)})`);
  const c2 = spotBeside(b, t, U(b, 1), false);
  ok(Math.abs(c2.x - t.x) < 0.05 && c2.z > t.z, `spotBeside front = straight in front (${c2.x.toFixed(2)},${c2.z.toFixed(2)})`);
}

// ====================================================================== bronze
{
  const base = solo('vesper');
  const v0 = U(base, 1);
  const stat = (aug: string, s: Parameters<Unit['stat']>[0]) => U(solo('vesper', [aug]), 1).stat(s);
  near(stat('temperedPlate', 'armor') - v0.stat('armor'), 30, 0.01, 'Tempered Plate +30 armor');
  near(stat('hexweave', 'mr') - v0.stat('mr'), 30, 0.01, 'Hexweave +30 MR');
  near(U(solo('vesper', ['oakheart']), 1).maxHp - v0.maxHp, 180, 0.01, 'Oakheart +180 HP');
  near(U(solo('vesper', ['oakheart']), 1).hp, U(solo('vesper', ['oakheart']), 1).maxHp, 0.01, 'Oakheart starts at full HP');
  near(stat('honedEdge', 'ad') / v0.stat('ad'), 1.18, 0.001, 'Honed Edge +18% AD');
  near(stat('swiftstring', 'as') / v0.stat('as'), 1.18, 0.001, 'Swiftstring +18% AS');
  near(stat('inkwell', 'ap') - v0.stat('ap'), 20, 0.01, 'Inkwell +20 AP');
  near(stat('falconEye', 'crit') - v0.stat('crit'), 0.25, 0.001, 'Falcon Eye +25% crit');
  near(U(solo('vesper', ['dawnDew']), 1).mana - v0.mana, 25, 0.01, 'Dawn Dew +25 mana');
  near(stat('leechthorn', 'vamp'), 0.12, 0.001, 'Leechthorn 12% omnivamp');
  near(stat('warPaint', 'amp') / v0.stat('amp'), 1.1, 0.001, 'War Paint +10% dmg');
  near(stat('mossrunner', 'speed') / v0.stat('speed'), 1.4, 0.001, 'Mossrunner +40% speed');
  near(stat('mossrunner', 'as') / v0.stat('as'), 1.12, 0.001, 'Mossrunner +12% AS');
  let b = solo('vesper', ['cairnstone']);
  run(b, 2);
  near(U(b, 1).shield, 320, 1, 'Cairnstone 320 shield');
  // duplicates stack (fusion merges augment lists)
  near(U(solo('vesper', ['temperedPlate', 'temperedPlate']), 1).stat('armor') - v0.stat('armor'), 60, 0.01, 'two Tempered Plates stack');
  near(U(solo('vesper', ['honedEdge', 'honedEdge']), 1).stat('ad') / v0.stat('ad'), 1.18 * 1.18, 0.001, 'two Honed Edges stack');
  // leech actually heals
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['leechthorn'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }]);
  const u = U(b, 1);
  u.hp = 100;
  const dealt = b.damage(u, U(b, 2), 200, 'true');
  near(u.hp, 100 + dealt * 0.12, 0.5, 'Leechthorn heals 12% of damage dealt');
}

// ====================================================================== silver
{
  // Second Breath: heals once below 40%, not on a lethal hit
  let b = solo('vesper', ['secondBreath']);
  let u = U(b, 1);
  b.damage(null, u, u.maxHp * 0.65, 'true');
  near(u.hp, u.maxHp * 0.35 + u.maxHp * 0.24, 1, 'Second Breath heals 24% below 40%');
  const hp = u.hp;
  b.damage(null, u, u.maxHp * 0.4, 'true');
  ok(u.hp < hp - u.maxHp * 0.39, 'Second Breath only once');
  b = solo('vesper', ['secondBreath']);
  u = U(b, 1);
  b.damage(null, u, u.maxHp * 2, 'true');
  ok(!u.alive, 'Second Breath does not save from a lethal hit');

  // Bramble Mail
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['brambleMail'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }]);
  near(U(b, 1).stat('armor') - U(solo('vesper'), 1).stat('armor'), 20, 0.01, 'Bramble Mail +20 armor');
  const e = U(b, 2);
  const e0 = e.hp;
  const taken = b.damage(e, U(b, 1), 200, 'true');
  near(e0 - e.hp, Math.round(taken * 0.18), 1.5, 'Bramble Mail reflects 18%');

  // Mana Tide
  const m0 = solo('vesper'), m1 = solo('vesper', ['manaTide']);
  run(m0, 30); run(m1, 30);
  near(U(m1, 1).mana - U(m0, 1).mana, 4, 0.1, 'Mana Tide +4 mana/s');

  // Opening Volley
  b = solo('vesper', ['openingVolley']);
  near(U(b, 1).stat('as') / U(solo('vesper'), 1).stat('as'), 1.5, 0.001, 'Opening Volley +50% AS at start');
  run(b, 151);
  near(U(b, 1).stat('as') / U(solo('vesper'), 1).stat('as'), 1, 0.001, 'Opening Volley ends after 5s');

  // Headsman's Axe
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['headsman'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }]);
  U(b, 2).hp = U(b, 2).maxHp * 0.3;
  let d = b.damage(U(b, 1), U(b, 2), 100, 'true');
  const x = dmgEv(b, (e) => e.tag === 'x:exec');
  ok(x.length === 1, "Headsman's Axe triggers below 40%");
  if (x[0]) near(x[0].amount, d * 0.3, 1.5, "Headsman's Axe +30% damage");
  U(b, 2).hp = U(b, 2).maxHp;
  b.damage(U(b, 1), U(b, 2), 100, 'true');
  ok(dmgEv(b, (e) => e.tag === 'x:exec').length === 1, "Headsman's Axe not above 40%");

  // Rimetip / Kindling / Viper Oil
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['rimetip', 'kindling', 'viperOil'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }]);
  b.basicHit(U(b, 1), U(b, 2));
  ok(U(b, 2).has('chill'), 'Rimetip chills');
  ok(dmgEv(b, (e) => e.tag === 'rime').length === 1, 'Rimetip +30 magic');
  const burn = U(b, 2).statuses.get('burn');
  ok(burn && Math.abs(burn.value - U(b, 2).maxHp * 0.03) < 0.01, 'Kindling burn 3% max HP/s');
  ok(U(b, 2).statuses.get('poison')?.value === 28, 'Viper Oil poison 28/s');
  // isolate the burn on a lone target: 3s burn = 6 pulses
  b = solo('vesper');
  b.status(U(b, 2), 'burn', 3, 100, 1);
  run(b, 95);
  ok(dmgEv(b, (e) => e.tag === 'burn').length === 6, `3s burn pulses 6 times (got ${dmgEv(b, (e) => e.tag === 'burn').length})`);

  // Resonance
  b = battle([{ hero: 'grimmet', col: 3, row: 4, augments: ['resonance'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }]);
  const ap0 = U(b, 1).stat('ap');
  castNow(b, U(b, 1));
  near(U(b, 1).stat('ap') - ap0, 30, 0.01, 'Resonance +30 AP after 1 cast');
  castNow(b, U(b, 1));
  near(U(b, 1).stat('ap') - ap0, 60, 0.01, 'Resonance +60 AP after 2 casts');

  // Momentum: stacks on one target, resets on a switch
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['momentum'] }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }, { hero: 'tomo', team: 1, col: 4, row: 3, star: 3 }]);
  const as0 = U(b, 1).stat('as');
  for (let i = 0; i < 8; i++) b.basicHit(U(b, 1), U(b, 2));
  near(U(b, 1).stat('as') / as0, 1.54, 0.001, 'Momentum caps at +54% AS');
  b.basicHit(U(b, 1), U(b, 3));
  near(U(b, 1).stat('as') / as0, 1.09, 0.001, 'Momentum resets on a new target');

  // Featherstep: the first attack is dodged, then 4s cooldown
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['featherstep'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }]);
  run(b, 1);
  const hv = U(b, 1).hp;
  b.basicHit(U(b, 2), U(b, 1));
  ok(U(b, 1).hp === hv && fxEv(b, 'augFeather').length === 1, 'Featherstep dodges an attack');
  b.basicHit(U(b, 2), U(b, 1));
  ok(U(b, 1).hp < hv, 'Featherstep then waits');
  const h2 = U(b, 1).hp;
  b.damage(U(b, 2), U(b, 1), 50, 'magic');
  ok(U(b, 1).hp < h2, 'Featherstep never dodges spells');

  // Rallying Horn
  b = battle([{ hero: 'grimmet', col: 3, row: 5, augments: ['rallyingHorn'] }, { hero: 'tomo', col: 3, row: 6 }, { hero: 'halvard', team: 1, col: 3, row: 4 }]);
  const asG = U(b, 2).stat('as');
  specialNow(b, U(b, 1));
  run(b, 10);
  ok(U(b, 2).stat('as') / asG > 1.29, 'Rallying Horn: special hastes nearby allies');
}

// ====================================================================== gold
{
  // Guardian Feather
  let b = solo('vesper', ['guardianFeather']);
  let u = U(b, 1);
  b.damage(null, u, 99999, 'true');
  ok(u.alive && u.has('untargetable') && u.has('stun'), 'Guardian Feather holds the hero');
  run(b, 61);
  near(u.hp, u.maxHp * 0.25 + 1, 2, 'Guardian Feather returns with 25%');
  run(b, 5);
  b.damage(null, u, 99999, 'true');
  ok(!u.alive, 'Guardian Feather only once');
  // the halo works even when CC immune (Giantform)
  b = solo('vesper', ['giantform', 'guardianFeather']);
  b.damage(null, U(b, 1), 99999, 'true');
  ok(U(b, 1).has('stun'), 'Guardian Feather halo holds a CC-immune hero');

  // Thunder Seal
  b = battle([{ hero: 'halvard', col: 3, row: 4, augments: ['thunderSeal'] }, { hero: 'tomo', team: 1, col: 3, row: 3 }, { hero: 'tomo', team: 1, col: 4, row: 3 }]);
  for (let i = 0; i < 8; i++) b.basicHit(U(b, 1), U(b, 2));
  ok(dmgEv(b, (e) => e.tag === 'thunder' && e.u === 2).length === 2, 'Thunder Seal every 3rd attack');
  ok(dmgEv(b, (e) => e.tag === 'thunder' && e.u === 3).length === 2, 'Thunder Seal arcs to another enemy');

  // Crimson Oath
  b = solo('vesper', ['crimsonOath']);
  u = U(b, 1);
  near(u.stat('vamp'), 0.25, 0.001, 'Crimson Oath +25% omnivamp');
  b.heal(u, 200, u);
  near(u.shield, 200, 1, 'Crimson Oath overheal -> shield');
  b.heal(u, 99999, u);
  near(u.shield, u.maxHp * 0.4, 1, 'Crimson Oath shield capped at 40%');

  // Echo Strike
  b = battle([{ hero: 'halvard', col: 3, row: 4, augments: ['echoStrike'] }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  for (let i = 0; i < 200; i++) { b.basicHit(U(b, 1), U(b, 2)); U(b, 2).hp = U(b, 2).maxHp; }
  const echo = dmgEv(b, (e) => e.tag === 'echo').length;
  ok(echo > 90 && echo < 130, `Echo Strike ~55% (${echo}/200)`);

  // Brimming Chalice
  b = battle([{ hero: 'grimmet', col: 3, row: 4, augments: ['brimmingChalice'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }]);
  castNow(b, U(b, 1));
  near(U(b, 1).mana, U(b, 1).stat('mana') * 0.8, 0.5, 'Brimming Chalice refunds 80%');

  // Ironbloom
  b = solo('vesper', ['ironbloom']);
  u = U(b, 1);
  const a0 = u.stat('armor');
  for (let i = 0; i < 30; i++) b.damage(null, u, 1, 'true');
  near(u.stat('armor') - a0, 24, 0.01, 'Ironbloom +2 armor x 12 max');
  near(u.stat('amp') / U(solo('vesper'), 1).stat('amp'), 1.24, 0.001, 'Ironbloom +24% dmg at max');

  // Kindled Spirit
  near(U(solo('vesper', ['kindledSpirit']), 1).special, 30, 0.01, 'Kindled Spirit special starts at 30');

  // Frenzy
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['frenzy'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }, FAR]);
  u = U(b, 1);
  u.hp = 100;
  const as0 = u.stat('as');
  b.damage(u, U(b, 2), 99999, 'true');
  near(u.stat('as') / as0, 1.6, 0.001, 'Frenzy +60% AS on kill');
  near(u.hp, 100 + u.maxHp * 0.25, 1, 'Frenzy heals 25% on kill');

  // Quakestep
  b = battle([{ hero: 'elowen', col: 3, row: 4, augments: ['quakestep'], star: 2 }, { hero: 'tomo', team: 1, col: 3, row: 3 }]);
  castNow(b, U(b, 1));
  ok(U(b, 2).has('knockup'), 'Quakestep knocks up');
  ok(fxEv(b, 'augQuake').length === 1, 'Quakestep fx');

  // Bulwark Banner
  b = battle([{ hero: 'vesper', col: 3, row: 5, augments: ['bulwarkBanner'], star: 2 }, { hero: 'grimmet', col: 3, row: 7 }, { hero: 'rook', col: 0, row: 7 }, FAR]);
  run(b, 3);
  near(U(b, 2).shields.find((s) => s.key?.startsWith('a_bulwark'))?.amt ?? 0, 420, 1, 'Bulwark Banner 210 x star to allies in 2 hexes');
  ok(!U(b, 3).shields.some((s) => s.key?.startsWith('a_bulwark')), 'Bulwark Banner not beyond 2 hexes');

  // Shadowstep: blinks behind the weakest enemy in range, next attack crits
  b = battle([{ hero: 'sayo', col: 3, row: 6, augments: ['shadowstep'] }, { hero: 'tomo', team: 1, col: 2, row: 3, star: 3 }, { hero: 'elowen', team: 1, col: 4, row: 3 }]);
  U(b, 3).hp = U(b, 3).maxHp * 0.3;
  run(b, 61);
  ok(fxEv(b, 'augShadowOut').length === 1 && U(b, 1).target === 3, 'Shadowstep picks the weakest enemy');
  ok(b.wd(U(b, 1), U(b, 3)) < 1.2, 'Shadowstep lands next to it');

  // Mirror Ward: blocks a magic hit and returns 60%
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['mirrorWard'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }]);
  run(b, 31);
  const hp0 = U(b, 1).hp;
  b.damage(U(b, 2), U(b, 1), 200, 'magic');
  ok(U(b, 1).hp === hp0 && dmgEv(b, (e) => e.tag === 'x:mirror' && e.u === 2).length === 1, 'Mirror Ward blocks and reflects a spell');
  b.damage(U(b, 2), U(b, 1), 200, 'magic');
  ok(U(b, 1).hp < hp0, 'Mirror Ward then recharges');
}

// ====================================================================== prismatic
{
  // Twin Souls: special twice
  let b = battle([{ hero: 'grimmet', col: 3, row: 4, augments: ['twinSouls'] }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  specialNow(b, U(b, 1));
  run(b, 60);
  ok(specialNow(b, U(b, 1)), 'Twin Souls second special');
  {
    const c = battle([{ hero: 'grimmet', col: 3, row: 4 }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
    specialNow(c, U(c, 1));
    run(c, 60);
    ok(!specialNow(c, U(c, 1)), 'without Twin Souls only one special');
  }

  // Mirror Rite: Rook's swarm is cast twice, the echo at reduced power
  b = battle([{ hero: 'rook', col: 3, row: 6, augments: ['mirrorRite'] }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  castNow(b, U(b, 1));
  run(b, 90);
  ok(fxEv(b, 'crowSwarm').length === 2, `Mirror Rite recasts (${fxEv(b, 'crowSwarm').length})`);
  const pecks = dmgEv(b, (e) => e.u === 2 && e.src === 1 && e.tag === 'crows').map((e) => e.amount);
  ok(pecks.length >= 6 && Math.min(...pecks) < Math.max(...pecks) * 0.9, `Mirror Rite swarm at reduced power (${pecks.length})`);

  // Splitshot
  b = battle([{ hero: 'halvard', col: 3, row: 4, augments: ['splitshot'] }, { hero: 'tomo', team: 1, col: 3, row: 3 }, { hero: 'tomo', team: 1, col: 4, row: 3 }, { hero: 'tomo', team: 1, col: 2, row: 3 }]);
  b.basicHit(U(b, 1), U(b, 2));
  run(b, 8);
  ok(dmgEv(b, (e) => e.tag === 'split').map((e) => e.u).sort().join() === '3,4', 'Splitshot bounces to 2 others');

  // Giantform
  b = solo('vesper', ['giantform']);
  near(U(b, 1).maxHp / U(solo('vesper'), 1).maxHp, 1.35, 0.001, 'Giantform +35% HP');
  near(U(b, 1).stat('amp') / U(solo('vesper'), 1).stat('amp'), 1.15, 0.001, 'Giantform +15% dmg');
  near(U(b, 1).stat('as') / U(solo('vesper'), 1).stat('as'), 0.9, 0.001, 'Giantform -10% AS');
  b.status(U(b, 1), 'stun', 1);
  ok(!U(b, 1).has('stun') && U(b, 1).mem.giant === 1, 'Giantform CC immune + giant flag');

  // Deathless Vow
  b = solo('vesper', ['deathlessVow']);
  let u = U(b, 1);
  b.damage(null, u, 99999, 'true');
  ok(u.alive && u.hp >= 1, 'Deathless Vow survives lethal');
  run(b, 60);
  b.damage(null, u, 99999, 'true');
  ok(u.alive, 'Deathless Vow unkillable during 3s');
  run(b, 31);
  near(u.hp, 1 + u.maxHp * 0.2, 2, 'Deathless Vow heals 20% after');
  b.damage(null, u, 99999, 'true');
  ok(!u.alive, 'Deathless Vow only once');

  // Corpse Bloom
  b = battle([{ hero: 'vesper', col: 3, row: 5, augments: ['corpseBloom'] }, { hero: 'halvard', team: 1, col: 3, row: 3 }, { hero: 'halvard', team: 1, col: 4, row: 3 }, { hero: 'halvard', team: 1, col: 0, row: 0 }]);
  b.damage(U(b, 1), U(b, 2), 99999, 'true');
  ok(dmgEv(b, (e) => e.tag === 'bloom').map((e) => e.u).join() === '3', 'Corpse Bloom hits enemies next to the victim');

  // Quicksilver
  b = solo('vesper', ['quicksilver']);
  near(U(b, 1).stat('mana') / U(solo('vesper'), 1).stat('mana'), 0.75, 0.001, 'Quicksilver -25% mana cost');
  near(U(b, 1).stat('as') / U(solo('vesper'), 1).stat('as'), 1.5, 0.001, 'Quicksilver +50% AS');

  // Prism Lance hits the line
  b = battle([{ hero: 'grimmet', col: 3, row: 5, augments: ['prismLance'] }, { hero: 'tomo', team: 1, col: 3, row: 4 }, { hero: 'tomo', team: 1, col: 3, row: 2 }, { hero: 'tomo', team: 1, col: 0, row: 1 }]);
  castNow(b, U(b, 1));
  ok(dmgEv(b, (e) => e.tag === 'prism').map((e) => e.u).sort().join() === '2,3', 'Prism Lance hits enemies in the line');

  // Hourglass of Ash: back to the Health of 3s ago, once
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['hourglass'] }, FAR]);
  u = U(b, 1);
  run(b, 120);
  const full = u.hp;
  b.damage(null, u, u.maxHp * 0.9, 'true');
  ok(u.alive && u.hp >= full - 2 && fxEv(b, 'augHourglass').length === 1, 'Hourglass rewinds a big hit');
  run(b, 120);
  b.damage(null, u, u.maxHp * 5, 'true');
  ok(!u.alive, 'Hourglass only once');
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['hourglass'] }, FAR]);
  run(b, 120);
  b.damage(null, U(b, 1), 99999, 'true');
  ok(U(b, 1).alive, 'Hourglass also saves from a lethal hit');

  // Red Harvest
  b = battle([{ hero: 'vesper', col: 3, row: 4, augments: ['redHarvest'] }, { hero: 'grimmet', col: 2, row: 6 }, { hero: 'halvard', team: 1, col: 3, row: 3 }, FAR]);
  run(b, 2);
  near(U(b, 1).stat('vamp'), 0.25, 0.001, 'Red Harvest 25% on the bearer');
  near(U(b, 2).stat('vamp'), 0.1, 0.001, 'Red Harvest 10% on allies');
  U(b, 2).hp = 100;
  b.damage(U(b, 1), U(b, 3), 99999, 'true');
  near(U(b, 2).hp, 100 + U(b, 2).maxHp * 0.08, 1, 'Red Harvest takedown heals allies 8%');
}

// ====================================================================== legendary
{
  const fight = (aug: string, hero: HeroId = 'tomo', star = 1) =>
    battle([
      { hero, col: 3, row: 7, augments: [aug], star },
      { hero: 'grimmet', col: 2, row: 4, star: 2 },
      { hero: 'tomo', team: 1, col: 3, row: 0, star: 3 },
      { hero: 'tomo', team: 1, col: 2, row: 1, star: 3 },
      { hero: 'tomo', team: 1, col: 4, row: 1, star: 3 },
    ], 3);
  const check = (aug: string, at: number, tags: string[]) => {
    const b = fight(aug);
    run(b, at + 200);
    const l = legEv(b);
    ok(l.length === 1 && l[0].aug === aug, `${aug} legendary event fires once`);
    if (l[0]) ok(Math.abs(l[0].t - at) <= 1, `${aug} fires at tick ${at} (got ${l[0].t})`);
    for (const t of tags) ok(dmgEv(b, (e) => e.tag === t).length > 0, `${aug} deals '${t}' damage`);
    return b;
  };
  check('firstForge', 180, ['forge', 'burn']);
  check('lanternNight', 210, ['lantern']);
  check('heavenBrush', 210, ['brush', 'seal']);
  check('auroraCrown', 270, ['aurora', 'auroraShatter']);
  check('greatBell', 195, ['bell']);
  check('drownedMoon', 240, ['tide']);
  // Aurora triggers early below 50% and freezes every enemy
  let b = fight('auroraCrown');
  b.damage(null, U(b, 1), U(b, 1).maxHp * 0.6, 'true');
  ok(legEv(b).length === 1, 'Crown of the Aurora triggers below 50%');
  run(b, 37);
  ok([3, 4, 5].every((i) => U(b, i).has('freeze')), 'Crown of the Aurora freezes every enemy');
  // Forge tempers nearby allies; Bell cleanses allies
  b = fight('firstForge');
  run(b, 180 + 40);
  ok(U(b, 1).buffs.some((x) => x.key === 'a_tempered' && x.add === 30), 'First Forge tempers the bearer');
  b = fight('greatBell');
  run(b, 195 + 30);
  U(b, 2).statuses.set('stun', { kind: 'stun', until: b.tick + 300, value: 0, src: 3 });
  run(b, 8);
  ok(!U(b, 2).has('stun'), 'Great Bell toll cleanses allies');
  // Spacing: two legendaries at the same time never overlap
  b = battle([
    { hero: 'tomo', col: 3, row: 7, augments: ['firstForge', 'greatBell'], star: 3 },
    { hero: 'tomo', team: 1, col: 3, row: 0, star: 3, augments: ['lanternNight', 'heavenBrush'] },
    { hero: 'tomo', team: 1, col: 2, row: 1, star: 3 },
  ], 4);
  run(b, 600);
  const ts = legEv(b).map((e) => e.t);
  ok(ts.length === 4, `4 legendaries all fire (${ts.length})`);
  ok(ts.every((t, i) => i === 0 || t - ts[i - 1] >= LEG_GAP), `legendaries spaced >= ${LEG_GAP} ticks (${ts.join(',')})`);
  // a legendary on a hero always fires in normal fights unless it died first
  let fired = 0, n = 0;
  for (let s = 0; s < 40; s++) {
    for (const aug of AUG_LIST.filter((a) => a.tier === 'legendary')) {
      const bb = battle([
        { hero: 'halvard', col: 3, row: 4, star: 2, augments: [aug.id] }, { hero: 'rook', col: 3, row: 7 }, { hero: 'elowen', col: 5, row: 6 },
        { hero: 'grimmet', team: 1, col: 3, row: 3, star: 2 }, { hero: 'lumi', team: 1, col: 2, row: 0 }, { hero: 'vesper', team: 1, col: 5, row: 1 },
      ], s);
      bb.runToEnd();
      n++;
      const u = U(bb, 1);
      const at = aug.id === 'auroraCrown' ? 270 : 240;
      if (legEv(bb).length || (!u.alive && u.deadAt < at) || bb.tick < at) fired++;
    }
  }
  ok(fired === n, `legendaries fire whenever the hero survives to the trigger (${fired}/${n})`);
}

// ====================================================================== classes
{
  const team = (heroes: HeroId[], extra: S[] = []) => battle([...heroes.map((h, i) => ({ hero: h, col: i % 7, row: 7 - Math.floor(i / 7) })), ...extra, FAR]);
  // Ironclad
  let b = team(['halvard']);
  let c = team(['vesper']);
  near(U(b, 1).maxHp / HEROES.halvard.stats.hp, 1.12, 0.001, 'Ironclad 1: +12% HP');
  b = team(['halvard', 'hilde', 'grimmet']);
  run(b, 2);
  near(U(b, 1).shield, U(b, 1).maxHp * 0.2, 1, 'Ironclad 3: 20% shield');
  b = team(['halvard', 'hilde', 'grimmet', 'tomo', 'halvard', 'rook']);
  near(U(b, 6).stat('armor') - HEROES.rook.stats.armor, 25, 0.01, 'Ironclad 5: allies +25 armor');
  near(U(b, 1).stat('armor') - HEROES.halvard.stats.armor, 50, 0.01, 'Ironclad 5: ironclads +50 armor');
  b = team(['halvard', 'hilde', 'grimmet', 'tomo', 'halvard', 'hilde', 'grimmet']);
  ok(U(b, 1).ccImmune > 0 && Math.abs(U(b, 1).reflect - 0.25) < 1e-9, 'Ironclad 7: CC immune + 25% reflect');
  // Blademaster
  b = team(['vesper']);
  c = team(['hilde']);
  near(U(b, 1).stat('as') / 0.8, 1.12, 0.001, 'Blademaster 1: +12% AS');
  b = team(['vesper', 'halvard', 'sayo'], [{ hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  for (let i = 0; i < 400; i++) { b.basicHit(U(b, 1), U(b, 4)); U(b, 4).hp = U(b, 4).maxHp; }
  const dbl = dmgEv(b, (e) => e.tag === 'double').length;
  ok(dbl > 70 && dbl < 130, `Blademaster 3: 25% double strike (${dbl}/400)`);
  b = team(['vesper', 'halvard', 'sayo', 'sable', 'vesper']);
  near(U(b, 1).stat('crit') - HEROES.vesper.stats.crit, 0.3, 0.001, 'Blademaster 5: +30% crit');
  b = team(['vesper', 'halvard', 'sayo', 'sable', 'vesper', 'halvard', 'sayo'], [{ hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  for (let i = 1; i <= 6; i++) { U(b, 2).attacks = i; b.basicHit(U(b, 2), U(b, 8)); }
  ok(fxEv(b, 'bladeWave').length === 2, 'Blademaster 7: every 3rd attack blade wave');
  // Arcanist
  b = team(['grimmet']);
  near(U(b, 1).stat('ap'), 120, 0.01, 'Arcanist 1: +20 AP');
  b = team(['grimmet', 'sable', 'rook', 'vesper']);
  near(U(b, 1).stat('ap'), 145, 0.01, 'Arcanist 3: arcanists +45');
  near(U(b, 4).stat('ap'), 120, 0.01, 'Arcanist 3: allies +20');
  b = team(['grimmet', 'sable', 'rook', 'lumi', 'grimmet']);
  c = team(['grimmet', 'sable', 'rook', 'grimmet']);
  run(b, 30); run(c, 30);
  near(U(b, 1).mana - U(c, 1).mana, 3, 0.1, 'Arcanist 5: 3 mana/s');
  b = team(['grimmet', 'sable', 'rook', 'lumi', 'grimmet', 'sable', 'rook'], [{ hero: 'tomo', team: 1, col: 3, row: 6, star: 3 }]);
  {
    // korrin at (0,7) – put the target next to him
    const k = U(b, 1);
    const before = b.events.length;
    castNow(b, k);
    run(b, 14);
    ok(fxEv(b, 'echo').length >= 1 && b.events.slice(before).filter((e) => e.type === 'fx' && e.name === 'forgeBeam' && e.u === 1).length === 2, 'Arcanist 7: ability echoes');
  }
  // Hunter
  b = team(['hilde']);
  near(U(b, 1).stat('amp'), 1.1, 0.001, 'Hunter 1: +10% dmg');
  b = team(['hilde', 'vesper', 'elowen']);
  near(U(b, 1).stat('range'), 4, 0.01, 'Hunter 3: +1 range');
  near(U(b, 1).stat('as') / HEROES.hilde.stats.as, 1.2, 0.001, 'Hunter 3: +20% AS');
  b = team(['hilde', 'vesper', 'elowen', 'rook', 'hilde'], [{ hero: 'tomo', team: 1, col: 3, row: 3 }]);
  b.basicHit(U(b, 1), U(b, 6));
  ok(U(b, 6).statuses.get('mark')?.value === 0.2, 'Hunter 5: mark 20%');
  b = team(['hilde', 'vesper', 'elowen', 'rook', 'hilde', 'vesper', 'elowen'], [{ hero: 'tomo', team: 1, col: 3, row: 3 }, { hero: 'tomo', team: 1, col: 4, row: 3 }, { hero: 'tomo', team: 1, col: 2, row: 3 }]);
  b.basicHit(U(b, 1), U(b, 8));
  run(b, 20);
  ok(dmgEv(b, (e) => e.tag === 'split').length === 2, 'Hunter 7: 2 split shots');
  // Oracle
  b = team(['elowen']);
  U(b, 1).hp = 100;
  run(b, 30);
  near(U(b, 1).hp, 100 + U(b, 1).maxHp * 0.02, 1.5, 'Oracle 1: 2%/s regen');
  b = team(['elowen', 'sayo', 'lumi', 'vesper']);
  U(b, 1).alive = false; // the first oracle is gone: the pulse must continue
  U(b, 4).hp = 100;
  // free movement closes distance fast: keep the lone enemy out of this check
  b.units[b.units.length - 1].statuses.set('stun', { kind: 'stun', until: 1e9, value: 0, src: -1 });
  run(b, 151);
  ok(fxEv(b, 'oracleHeal').length === 1 && U(b, 4).hp > 100 + U(b, 4).maxHp * 0.14, 'Oracle 3: 15% heal every 5s, even after the first Oracle falls');
  b = team(['elowen', 'sayo', 'lumi', 'tomo', 'elowen']);
  near(U(b, 1).stat('healAmp'), 1.25, 0.001, 'Oracle 5: +25% healing');
  b = battle([{ hero: 'elowen', col: 3, row: 7 }, { hero: 'sayo', col: 3, row: 6 }, { hero: 'lumi', col: 0, row: 7 }, { hero: 'tomo', col: 6, row: 7 }, { hero: 'elowen', col: 6, row: 5 }, FAR]);
  run(b, 121);
  ok(U(b, 2).shields.some((s) => s.key === 'or5'), 'Oracle 5: adjacent shield');
  b = team(['elowen', 'sayo', 'lumi', 'tomo', 'elowen', 'sayo', 'lumi']);
  b.damage(null, U(b, 2), 99999, 'true');
  ok(U(b, 2).alive && Math.abs(U(b, 2).hp - U(b, 2).maxHp * 0.5) < 1, "Oracle 7: Fate's Grace 50%");
  b.damage(null, U(b, 3), 99999, 'true');
  ok(!U(b, 3).alive, "Oracle 7: Fate's Grace only once per team");
}

// ====================================================================== kits
{
  const duel = (hero: HeroId, star = 1, foe: HeroId = 'tomo', foeStar = 3) => battle([{ hero, col: 3, row: 4, star }, { hero: foe, team: 1, col: 3, row: 3, star: foeStar }]);
  // Halvard: every 4th hit is caught, 3rd attack bashes, Aegis Slam taunts + shields, the oath shields allies
  let b = duel('halvard');
  let u = U(b, 1);
  const hp0 = u.hp;
  for (let i = 0; i < 3; i++) b.damage(U(b, 2), u, 50, 'true');
  const hp3 = u.hp;
  b.damage(U(b, 2), u, 50, 'true');
  ok(hp3 < hp0 && u.hp === hp3 && fxEv(b, 'oathParry').length === 1, 'Halvard catches every 4th hit');
  b = duel('halvard');
  for (let i = 1; i <= 3; i++) { U(b, 1).attacks = i; b.basicHit(U(b, 1), U(b, 2)); }
  ok(fxEv(b, 'shieldBash').length === 1 && U(b, 2).has('stun'), 'Halvard 3rd attack bashes and stuns');
  b = duel('halvard');
  castNow(b, U(b, 1));
  ok(U(b, 2).has('taunt') && U(b, 1).shields.some((s) => s.key === 'aegis'), 'Aegis Slam taunts + shields');
  b = battle([{ hero: 'halvard', col: 3, row: 4 }, { hero: 'elowen', col: 3, row: 6 }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  specialNow(b, U(b, 1));
  ok(U(b, 2).shields.some((s) => s.key === 'oathwall') && U(b, 2).buffs.some((x) => x.key === 'oathwall' && x.add === 0.2), 'Oath of the Wall shields allies + 20% DR');
  // Elowen: every 4th arrow heals, Thornvolley roots, the stag strikes and heals
  b = battle([{ hero: 'elowen', col: 3, row: 6 }, { hero: 'halvard', col: 3, row: 4 }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  U(b, 2).hp = 100;
  for (let i = 0; i < 4; i++) b.basicHit(U(b, 1), U(b, 3));
  run(b, 10);
  ok(U(b, 2).hp > 100 && fxEv(b, 'heartwood').length === 1, 'Elowen 4th arrow heals the lowest ally');
  b = battle([{ hero: 'elowen', col: 3, row: 6 }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  castNow(b, U(b, 1));
  run(b, 20);
  ok(U(b, 2).has('root'), 'Thornvolley roots its target');
  b = battle([{ hero: 'elowen', col: 3, row: 7 }, { hero: 'halvard', col: 3, row: 5 }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  U(b, 2).hp = U(b, 2).maxHp * 0.5;
  specialNow(b, U(b, 1));
  run(b, 40);
  ok(U(b, 3).has('knockup') || dmgEv(b, (e) => e.src === 1 && e.u === 3 && e.dtype === 'magic').length > 0, 'Spirit Stag strikes the enemy line');
  ok(b.events.some((e) => e.type === 'heal' && e.u === 2 && e.src === 1), 'Spirit Stag heals allies it passes');
  // Rook: crows mark, the swarm silences, the moon burns
  b = duel('rook');
  U(b, 1).attacks = 3;
  b.basicHit(U(b, 1), U(b, 2));
  run(b, 12);
  ok(U(b, 2).has('mark'), 'Rook 3rd attack crow marks');
  b = duel('rook');
  castNow(b, U(b, 1));
  ok(U(b, 2).has('silence'), 'Crow Swarm silences');
  b = duel('rook');
  specialNow(b, U(b, 1));
  run(b, 25);
  ok(U(b, 2).has('burn'), 'Harvest Moon burns');
  // Hilde: plants when still, splash, grapeshot pushes, mortars stun
  b = battle([{ hero: 'hilde', col: 3, row: 6 }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  run(b, 60);
  ok(U(b, 1).buffs.some((x) => x.key === 'plantA'), 'Hilde plants her feet after standing still');
  b = battle([{ hero: 'hilde', col: 3, row: 6 }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }, { hero: 'tomo', team: 1, col: 4, row: 3, star: 3 }]);
  b.basicHit(U(b, 1), U(b, 2));
  ok(dmgEv(b, (e) => e.tag === 'x:splash' && e.u === 3).length === 1, 'Blunderbuss splashes');
  b = duel('hilde', 1, 'tomo', 1);
  specialNow(b, U(b, 1));
  run(b, 60);
  ok(U(b, 2).has('stun') || b.events.some((e) => e.type === 'status' && e.u === 2 && e.kind === 'stun'), 'Big Bertha stuns');
  // Sayo: talismans negate big hits, Foxfire Draw dashes + burns
  b = duel('sayo');
  u = U(b, 1);
  const s0 = u.hp;
  b.damage(U(b, 2), u, u.maxHp * 0.3, 'true');
  b.damage(U(b, 2), u, u.maxHp * 0.3, 'true');
  ok(u.hp === s0 && u.mem.tal === 0, 'Sayo talismans negate two big hits');
  b.damage(U(b, 2), u, u.maxHp * 0.3, 'true');
  ok(u.hp < s0, 'third big hit lands');
  b = duel('sayo');
  castNow(b, U(b, 1));
  run(b, 8);
  ok(U(b, 2).has('burn'), 'Foxfire Draw burns');
  b = battle([{ hero: 'sayo', col: 3, row: 4 }, { hero: 'tomo', team: 1, col: 3, row: 3, star: 3 }]);
  specialNow(b, U(b, 1));
  run(b, 60);
  ok(dmgEv(b, (e) => e.tag === 'wisp').length === 9, 'Kitsune Bloom sends 9 wisps');
  // Tomo: shell up, bell stuns, sanctuary
  b = duel('tomo', 1, 'halvard', 1);
  u = U(b, 1);
  b.damage(null, u, u.maxHp * 0.65, 'true');
  ok(u.buffs.some((x) => x.key === 'shellUp' && x.add === 0.8), 'Tomo shells up below 40%');
  b = duel('tomo', 1, 'halvard', 1);
  castNow(b, U(b, 1));
  ok(U(b, 2).has('stun'), 'Temple Bell stuns');
  b = battle([{ hero: 'tomo', col: 3, row: 4 }, { hero: 'elowen', col: 3, row: 5 }, { hero: 'halvard', team: 1, col: 3, row: 3, star: 3 }]);
  specialNow(b, U(b, 1));
  run(b, 3);
  ok(U(b, 2).buffs.some((x) => x.key === 'sanctuary'), 'Sanctuary Shell protects allies inside');
  // Vesper: 4 dust poisons, ricochet bounces
  b = duel('vesper');
  for (let i = 0; i < 4; i++) b.basicHit(U(b, 1), U(b, 2));
  ok(U(b, 2).has('poison'), 'Vesper 4 dust poisons');
  b = battle([{ hero: 'vesper', col: 3, row: 6 }, ...[2, 3, 4, 5].map((c) => ({ hero: 'tomo' as HeroId, team: 1 as const, col: c, row: 3, star: 3 }))]);
  castNow(b, U(b, 1));
  run(b, 40);
  ok(new Set(dmgEv(b, (e) => e.src === 1 && e.dtype === 'phys' && e.tag === '').map((e) => e.u)).size === 4, 'Ricochet hits 4 enemies');
  // Grimmet: heat feeds the beam
  b = duel('grimmet');
  b.damage(U(b, 2), U(b, 1), 400, 'true');
  ok(U(b, 1).mem.heat > 100, 'Grimmet stores heat');
  castNow(b, U(b, 1));
  ok(U(b, 1).mem.heat === 0, 'Forge Beam spends the heat');
  // Sable: ink-born saves her once
  b = duel('sable');
  u = U(b, 1);
  b.damage(U(b, 2), u, u.maxHp * 2, 'true');
  ok(u.alive && u.has('untargetable'), 'Sable sinks into ink instead of dying');
  run(b, 40);
  b.damage(U(b, 2), u, u.maxHp * 2, 'true');
  ok(!u.alive, 'Ink-Born works once');
  // Lumi: pulses heal, lullaby freezes
  b = battle([{ hero: 'lumi', col: 3, row: 7 }, { hero: 'halvard', col: 3, row: 5 }, { hero: 'tomo', team: 1, col: 3, row: 0, star: 3 }]);
  U(b, 2).hp = U(b, 2).maxHp * 0.5;
  run(b, 65);
  ok(b.events.some((e) => e.type === 'heal' && e.u === 2 && e.src === 1), 'Bioluminescence heals the lowest ally');
  b = duel('lumi');
  castNow(b, U(b, 1));
  run(b, 30);
  ok(b.events.some((e) => e.type === 'status' && e.u === 2 && e.kind === 'freeze'), 'Tidal Lullaby freezes');
}

// ====================================================================== every augment on every hero runs without errors and is deterministic
{
  const heroes: HeroId[] = ['halvard', 'elowen', 'rook', 'hilde', 'sayo', 'tomo', 'vesper', 'grimmet', 'sable', 'lumi'];
  for (const a of AUG_LIST)
    for (const h of heroes) {
      const mk = () => battle([{ hero: h, col: 3, row: 5, augments: [a.id, a.id], star: 2 }, { hero: 'rook', col: 1, row: 7 }, { hero: 'halvard', team: 1, col: 3, row: 2, star: 2 }, { hero: 'lumi', team: 1, col: 5, row: 0 }], 11);
      const x = mk(), y = mk();
      x.runToEnd(); y.runToEnd();
      ok(x.tick === y.tick && x.events.length === y.events.length, `deterministic ${a.id} on ${h}`);
      for (const u of x.units) ok(!Number.isNaN(u.hp) && !Number.isNaN(u.mana), `no NaN ${a.id} ${h}`);
    }
}

console.log(`\naudit: ${passes} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
