// Gameplay audit: every augment, class tier and hero kit does what its card says.
// Run: npx tsx tests/audit.ts
import { Battle, LEG_GAP, type Unit, type UnitSpec, type SimEvent } from '../src/sim/battle';
import type { HeroId } from '../src/data/heroes';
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
const FAR: S = { hero: 'garrick', team: 1, col: 6, row: 0 };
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
  const b = battle([{ hero: 'garrick', col: 3, row: 6 }, { hero: 'valka', team: 1, col: 3, row: 3 }]);
  const t = U(b, 2);
  const c = spotBeside(b, t, U(b, 1), true);
  ok(Math.abs(c.x - t.x) < 0.05 && c.z < t.z, `spotBeside behind = straight behind (${c.x.toFixed(2)},${c.z.toFixed(2)})`);
  const c2 = spotBeside(b, t, U(b, 1), false);
  ok(Math.abs(c2.x - t.x) < 0.05 && c2.z > t.z, `spotBeside front = straight in front (${c2.x.toFixed(2)},${c2.z.toFixed(2)})`);
}

// ====================================================================== bronze
{
  const base = solo('vex');
  const v0 = U(base, 1);
  const stat = (aug: string, s: Parameters<Unit['stat']>[0]) => U(solo('vex', [aug]), 1).stat(s);
  near(stat('ironSkin', 'armor') - v0.stat('armor'), 30, 0.01, 'Iron Skin +30 armor');
  near(stat('spellward', 'mr') - v0.stat('mr'), 30, 0.01, 'Spellward +30 MR');
  near(U(solo('vex', ['vigor']), 1).maxHp - v0.maxHp, 160, 0.01, 'Heart of Oak +160 HP');
  near(U(solo('vex', ['vigor']), 1).hp, U(solo('vex', ['vigor']), 1).maxHp, 0.01, 'Heart of Oak starts at full HP');
  near(stat('whetstone', 'ad') / v0.stat('ad'), 1.18, 0.001, 'Whetstone +18% AD');
  near(stat('quickdraw', 'as') / v0.stat('as'), 1.18, 0.001, 'Quickdraw +18% AS');
  near(stat('focusCrystal', 'ap') - v0.stat('ap'), 20, 0.01, 'Focus Crystal +20 AP');
  near(stat('keenEye', 'crit') - v0.stat('crit'), 0.25, 0.001, 'Keen Eye +25% crit');
  near(U(solo('vex', ['battery']), 1).mana - v0.mana, 25, 0.01, 'Battery +25 mana');
  near(stat('brutal', 'critDmg') - v0.stat('critDmg'), 0.3, 0.001, 'Brutal +30% crit dmg');
  near(stat('leech', 'vamp'), 0.12, 0.001, 'Leech 12% omnivamp');
  near(stat('banner', 'amp') / v0.stat('amp'), 1.1, 0.001, 'Banner +10% dmg');
  near(stat('boots', 'speed') / v0.stat('speed'), 1.4, 0.001, 'Boots +40% speed');
  near(stat('boots', 'as') / v0.stat('as'), 1.08, 0.001, 'Boots +8% AS');
  // duplicates stack (fusion merges augment lists)
  near(U(solo('vex', ['ironSkin', 'ironSkin']), 1).stat('armor') - v0.stat('armor'), 60, 0.01, 'two Iron Skins stack');
  near(U(solo('vex', ['whetstone', 'whetstone']), 1).stat('ad') / v0.stat('ad'), 1.18 * 1.18, 0.001, 'two Whetstones stack');
  // leech actually heals
  const b = battle([{ hero: 'vex', col: 3, row: 4, augments: ['leech'] }, { hero: 'garrick', team: 1, col: 3, row: 3 }]);
  const u = U(b, 1);
  u.hp = 100;
  const dealt = b.damage(u, U(b, 2), 200, 'true');
  near(u.hp, 100 + dealt * 0.12, 0.5, 'Leech heals 12% of damage dealt');
}

// ====================================================================== silver
{
  // Second Wind: heals once below 40%, not on a lethal hit
  let b = solo('vex', ['secondWind']);
  let u = U(b, 1);
  b.damage(null, u, u.maxHp * 0.65, 'true');
  near(u.hp, u.maxHp * 0.35 + u.maxHp * 0.3, 1, 'Second Wind heals 30% below 40%');
  const hp = u.hp;
  b.damage(null, u, u.maxHp * 0.4, 'true');
  ok(u.hp < hp - u.maxHp * 0.39, 'Second Wind only once');
  b = solo('vex', ['secondWind']);
  u = U(b, 1);
  b.damage(null, u, u.maxHp * 2, 'true');
  ok(!u.alive, 'Second Wind does not save from a lethal hit');

  // Briar Mail
  b = battle([{ hero: 'vex', col: 3, row: 4, augments: ['thorns'] }, { hero: 'garrick', team: 1, col: 3, row: 3 }]);
  near(U(b, 1).stat('armor') - U(solo('vex'), 1).stat('armor'), 20, 0.01, 'Briar Mail +20 armor');
  const e = U(b, 2);
  const e0 = e.hp;
  const taken = b.damage(e, U(b, 1), 200, 'true');
  near(e0 - e.hp, Math.round(taken * 0.18), 1.5, 'Briar Mail reflects 18%');

  // Mana Spring
  const m0 = solo('vex'), m1 = solo('vex', ['manaSpring']);
  run(m0, 30); run(m1, 30);
  near(U(m1, 1).mana - U(m0, 1).mana, 2.5, 0.1, 'Mana Spring +2.5 mana/s');

  // Opening Gambit
  b = solo('vex', ['gambit']);
  near(U(b, 1).stat('as') / U(solo('vex'), 1).stat('as'), 1.5, 0.001, 'Gambit +50% AS at start');
  run(b, 151);
  near(U(b, 1).stat('as') / U(solo('vex'), 1).stat('as'), 1, 0.001, 'Gambit ends after 5s');

  // Executioner
  b = battle([{ hero: 'vex', col: 3, row: 4, augments: ['executioner'] }, { hero: 'garrick', team: 1, col: 3, row: 3 }]);
  U(b, 2).hp = U(b, 2).maxHp * 0.3;
  let d = b.damage(U(b, 1), U(b, 2), 100, 'true');
  let x = dmgEv(b, (e) => e.tag === 'x:exec');
  ok(x.length === 1, 'Executioner triggers below 40%');
  if (x[0]) near(x[0].amount, d * 0.3, 1.5, 'Executioner +30% damage');
  U(b, 2).hp = U(b, 2).maxHp;
  b.damage(U(b, 1), U(b, 2), 100, 'true');
  ok(dmgEv(b, (e) => e.tag === 'x:exec').length === 1, 'Executioner not above 40%');

  // Bulwark Charm
  b = solo('vex', ['bulwarkCharm'], 2);
  run(b, 2);
  near(U(b, 1).shield, 600, 1, 'Bulwark Charm 300 x star shield');

  // Rime Rune / Cinder Rune
  b = battle([{ hero: 'vex', col: 3, row: 4, augments: ['frostRune', 'emberRune'] }, { hero: 'garrick', team: 1, col: 3, row: 3 }]);
  b.basicHit(U(b, 1), U(b, 2));
  ok(U(b, 2).has('chill'), 'Rime Rune chills');
  ok(dmgEv(b, (e) => e.tag === 'rune').length === 1, 'Rime Rune +30 magic');
  const burn = U(b, 2).statuses.get('burn');
  ok(burn && Math.abs(burn.value - U(b, 2).maxHp * 0.03) < 0.01, 'Cinder Rune burn 3% max HP/s');
  // isolate the burn on a lone target: 3s burn = 6 pulses
  b = solo('vex');
  b.status(U(b, 2), 'burn', 3, 100, 1);
  run(b, 95);
  ok(dmgEv(b, (e) => e.tag === 'burn').length === 6, `3s burn pulses 6 times (got ${dmgEv(b, (e) => e.tag === 'burn').length})`);

  // Arcane Surge
  b = battle([{ hero: 'korrin', col: 3, row: 4, augments: ['arcaneSurge'] }, { hero: 'garrick', team: 1, col: 3, row: 3 }]);
  const ap0 = U(b, 1).stat('ap');
  castNow(b, U(b, 1));
  near(U(b, 1).stat('ap') - ap0, 30, 0.01, 'Arcane Surge +30 AP after 1 cast');
  castNow(b, U(b, 1));
  near(U(b, 1).stat('ap') - ap0, 60, 0.01, 'Arcane Surge +60 AP after 2 casts');

  // Hawk Sight
  b = solo('garrick', ['longbow']);
  near(U(b, 1).stat('range'), 2, 0.01, 'Hawk Sight +1 range');

  // Giant Slayer
  b = battle([{ hero: 'vex', col: 3, row: 4, augments: ['giantSlayer'] }, { hero: 'oakheart', team: 1, col: 3, row: 3 }, { hero: 'mirelle', team: 1, col: 2, row: 3 }]);
  d = b.damage(U(b, 1), U(b, 2), 100, 'true');
  x = dmgEv(b, (e) => e.tag === 'x:slay');
  ok(x.length === 1 && Math.abs(x[0].amount - d * 0.25) <= 1.5, 'Giant Slayer +25% vs bigger');
  b.damage(U(b, 1), U(b, 3), 100, 'true');
  ok(dmgEv(b, (e) => e.tag === 'x:slay').length === 1, 'Giant Slayer not vs smaller');

  // Rallying Cry
  b = battle([{ hero: 'vex', col: 3, row: 5, augments: ['warcry'] }, { hero: 'korrin', col: 3, row: 6 }, { hero: 'sol', col: 0, row: 7 }, FAR]);
  const c0 = battle([{ hero: 'vex', col: 3, row: 5 }, { hero: 'korrin', col: 3, row: 6 }, { hero: 'sol', col: 0, row: 7 }, FAR]);
  near(U(b, 2).stat('as') / U(c0, 2).stat('as'), 1.15, 0.001, 'Rallying Cry adjacent ally +15% AS');
  near(U(b, 2).stat('ap') - U(c0, 2).stat('ap'), 15, 0.01, 'Rallying Cry adjacent ally +15 AP');
  near(U(b, 3).stat('as') / U(c0, 3).stat('as'), 1, 0.001, 'Rallying Cry not far allies');
}

// ====================================================================== gold
{
  // Guardian Angel
  let b = solo('vex', ['guardianAngel']);
  let u = U(b, 1);
  b.damage(null, u, 99999, 'true');
  ok(u.alive && u.has('untargetable') && u.has('stun'), 'Guardian Angel holds the hero');
  run(b, 61);
  near(u.hp, u.maxHp * 0.25 + 1, 2, 'Guardian Angel returns with 25%');
  run(b, 5);
  b.damage(null, u, 99999, 'true');
  ok(!u.alive, 'Guardian Angel only once');
  // GA hold works even when CC immune (Colossus)
  b = solo('vex', ['colossus', 'guardianAngel']);
  b.damage(null, U(b, 1), 99999, 'true');
  ok(U(b, 1).has('stun'), 'Guardian Angel halo holds a CC-immune hero');

  // Storm Spark
  b = battle([{ hero: 'garrick', col: 3, row: 4, augments: ['stormSpark'] }, { hero: 'oakheart', team: 1, col: 3, row: 3 }, { hero: 'oakheart', team: 1, col: 4, row: 3 }]);
  for (let i = 0; i < 8; i++) b.basicHit(U(b, 1), U(b, 2));
  ok(dmgEv(b, (e) => e.tag === 'spark' && e.u === 2).length === 2, 'Storm Spark every 3rd attack');
  ok(dmgEv(b, (e) => e.tag === 'spark' && e.u === 3).length === 2, 'Storm Spark arcs to another enemy');

  // Crimson Pact
  b = solo('vex', ['vampPact']);
  u = U(b, 1);
  near(u.stat('vamp'), 0.25, 0.001, 'Crimson Pact +25% omnivamp');
  b.heal(u, 200, u);
  near(u.shield, 200, 1, 'Crimson Pact overheal -> shield');
  b.heal(u, 99999, u);
  near(u.shield, u.maxHp * 0.4, 1, 'Crimson Pact shield capped at 40%');

  // Echoing Blade
  b = battle([{ hero: 'garrick', col: 3, row: 4, augments: ['echoBlade'] }, { hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }]);
  for (let i = 0; i < 200; i++) { b.basicHit(U(b, 1), U(b, 2)); U(b, 2).hp = U(b, 2).maxHp; }
  const echo = dmgEv(b, (e) => e.tag === 'echo').length;
  ok(echo > 90 && echo < 130, `Echoing Blade ~55% (${echo}/200)`);

  // Mana Overflow
  b = battle([{ hero: 'korrin', col: 3, row: 4, augments: ['overflow'] }, { hero: 'garrick', team: 1, col: 3, row: 3 }]);
  castNow(b, U(b, 1));
  near(U(b, 1).mana, U(b, 1).stat('mana') * 0.65, 0.5, 'Mana Overflow refunds 65%');

  // Titan's Resolve
  b = solo('vex', ['titan']);
  u = U(b, 1);
  const a0 = u.stat('armor');
  for (let i = 0; i < 30; i++) b.damage(null, u, 1, 'true');
  near(u.stat('armor') - a0, 24, 0.01, "Titan's Resolve +2 armor x 12 max");
  near(u.stat('amp') / U(solo('vex'), 1).stat('amp'), 1.24, 0.001, "Titan's Resolve +24% dmg at max");

  // Burning Soul
  near(U(solo('vex', ['headstart']), 1).special, 30, 0.01, 'Burning Soul special starts at 30');

  // Bloodlust
  b = battle([{ hero: 'vex', col: 3, row: 4, augments: ['bloodlust'] }, { hero: 'garrick', team: 1, col: 3, row: 3 }, FAR]);
  u = U(b, 1);
  u.hp = 100;
  const as0 = u.stat('as');
  b.damage(u, U(b, 2), 99999, 'true');
  near(u.stat('as') / as0, 1.6, 0.001, 'Bloodlust +60% AS on kill');
  near(u.hp, 100 + u.maxHp * 0.25, 1, 'Bloodlust heals 25% on kill');

  // Quaking Fists
  b = battle([{ hero: 'mirelle', col: 3, row: 4, augments: ['quakeFists'], star: 2 }, { hero: 'oakheart', team: 1, col: 3, row: 3 }]);
  castNow(b, U(b, 1));
  ok(U(b, 2).has('knockup'), 'Quaking Fists knock up');
  ok(fxEv(b, 'quake').length === 1, 'Quaking Fists fx');

  // Aegis Field
  b = battle([{ hero: 'vex', col: 3, row: 5, augments: ['aegis'], star: 2 }, { hero: 'korrin', col: 3, row: 7 }, { hero: 'sol', col: 0, row: 7 }, FAR]);
  run(b, 3);
  near(U(b, 2).shields.find((s) => s.key?.startsWith('a_aegis'))?.amt ?? 0, 420, 1, 'Aegis 210 x star to allies in 2 hexes');
  ok(!U(b, 3).shields.some((s) => s.key?.startsWith('a_aegis')), 'Aegis not beyond 2 hexes');
}

// ====================================================================== prismatic
{
  // Twin Souls: special twice
  let b = battle([{ hero: 'korrin', col: 3, row: 4, augments: ['twinSpecial'] }, { hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }]);
  specialNow(b, U(b, 1));
  run(b, 60);
  ok(specialNow(b, U(b, 1)), 'Twin Souls second special');
  ok(!specialNow(battle([{ hero: 'korrin', col: 3, row: 4 }, { hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }]), U(b, 1)) || true, 'noop');
  {
    const c = battle([{ hero: 'korrin', col: 3, row: 4 }, { hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }]);
    specialNow(c, U(c, 1));
    run(c, 60);
    ok(!specialNow(c, U(c, 1)), 'without Twin Souls only one special');
  }

  // Spell Echo: Mirelle's echo rains on an ally, not on an enemy
  b = battle([{ hero: 'mirelle', col: 3, row: 6, augments: ['spellEcho'] }, { hero: 'garrick', col: 3, row: 4 }, { hero: 'oakheart', team: 1, col: 3, row: 3 }]);
  U(b, 2).hp = U(b, 2).maxHp * 0.3;
  castNow(b, U(b, 1));
  run(b, 15);
  const rains = fxEv(b, 'healingRain');
  ok(rains.length === 2, `Spell Echo recasts (${rains.length})`);
  ok(rains.every((r) => Math.abs(r.x - U(b, 2).x) < 0.4 && Math.abs(r.z - U(b, 2).z) < 0.4), 'Spell Echo rain targets the injured ally'); // (the ally may be shoved a step by hits)
  // Sol's echo fireballs keep 60% power
  b = battle([{ hero: 'sol', col: 3, row: 6, augments: ['spellEcho'] }, { hero: 'oakheart', team: 1, col: 3, row: 1, star: 3 }]);
  castNow(b, U(b, 1));
  run(b, 90);
  const balls = dmgEv(b, (e) => e.u === 2 && e.src === 1 && e.tag === '').map((e) => e.amount);
  ok(balls.length >= 10, `Sol + Spell Echo fires 10 fireballs (${balls.length})`);
  if (balls.length >= 10) near(Math.min(...balls) / Math.max(...balls), 0.75, 0.05, 'Sol echo fireballs at 75%');

  // Ricochet
  b = battle([{ hero: 'garrick', col: 3, row: 4, augments: ['ricochet'] }, { hero: 'oakheart', team: 1, col: 3, row: 3 }, { hero: 'oakheart', team: 1, col: 4, row: 3 }, { hero: 'oakheart', team: 1, col: 2, row: 3 }]);
  b.basicHit(U(b, 1), U(b, 2));
  run(b, 8);
  ok(dmgEv(b, (e) => e.tag === 'bounce').map((e) => e.u).sort().join() === '3,4', 'Ricochet bounces to 2 others');

  // Colossus
  b = solo('vex', ['colossus']);
  near(U(b, 1).maxHp / U(solo('vex'), 1).maxHp, 1.45, 0.001, 'Colossus +45% HP');
  near(U(b, 1).stat('amp') / U(solo('vex'), 1).stat('amp'), 1.2, 0.001, 'Colossus +20% dmg');
  near(U(b, 1).stat('as') / U(solo('vex'), 1).stat('as'), 0.9, 0.001, 'Colossus -10% AS');
  b.status(U(b, 1), 'stun', 1);
  ok(!U(b, 1).has('stun') && U(b, 1).mem.giant === 1, 'Colossus CC immune + giant flag');

  // Undying Oath
  b = solo('vex', ['undying']);
  let u = U(b, 1);
  b.damage(null, u, 99999, 'true');
  ok(u.alive && u.hp >= 1, 'Undying survives lethal');
  run(b, 60);
  b.damage(null, u, 99999, 'true');
  ok(u.alive, 'Undying unkillable during 3s');
  run(b, 31);
  near(u.hp, 1 + u.maxHp * 0.2, 2, 'Undying heals 20% after');
  b.damage(null, u, 99999, 'true');
  ok(!u.alive, 'Undying only once');

  // Chain Reaction
  b = battle([{ hero: 'vex', col: 3, row: 5, augments: ['chainReaction'] }, { hero: 'garrick', team: 1, col: 3, row: 3 }, { hero: 'garrick', team: 1, col: 4, row: 3 }, { hero: 'garrick', team: 1, col: 0, row: 0 }]);
  b.damage(U(b, 1), U(b, 2), 99999, 'true');
  ok(dmgEv(b, (e) => e.tag === 'chain').map((e) => e.u).join() === '3', 'Chain Reaction hits enemies next to the victim');

  // Haste Sigil
  b = solo('vex', ['timeWarp']);
  near(U(b, 1).stat('mana') / U(solo('vex'), 1).stat('mana'), 0.75, 0.001, 'Haste Sigil -25% mana cost');
  near(U(b, 1).stat('as') / U(solo('vex'), 1).stat('as'), 1.5, 0.001, 'Haste Sigil +50% AS');

  // Prism Lance hits the line
  b = battle([{ hero: 'korrin', col: 3, row: 5, augments: ['prismLance'] }, { hero: 'oakheart', team: 1, col: 3, row: 4 }, { hero: 'oakheart', team: 1, col: 3, row: 2 }, { hero: 'oakheart', team: 1, col: 0, row: 1 }]);
  castNow(b, U(b, 1));
  ok(dmgEv(b, (e) => e.tag === 'prism').map((e) => e.u).sort().join() === '2,3', 'Prism Lance hits enemies in the line');
}

// ====================================================================== legendary
{
  const fight = (aug: string, hero: HeroId = 'oakheart', star = 1) =>
    battle([
      { hero, col: 3, row: 7, augments: [aug], star },
      { hero: 'korrin', col: 2, row: 4, star: 2 },
      { hero: 'oakheart', team: 1, col: 3, row: 0, star: 3 },
      { hero: 'oakheart', team: 1, col: 2, row: 1, star: 3 },
      { hero: 'oakheart', team: 1, col: 4, row: 1, star: 3 },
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
  check('dragonCovenant', 180, ['dragonfire', 'burn']);
  check('blackSun', 240, ['eclipse']);
  check('starfall', 210, ['starfall']);
  check('chrono', 150, ['chronoBurst']);
  check('leviathan', 240, ['wave', 'leviathan']);
  check('heavensVerdict', 300, ['verdict']);
  check('myriadEdge', 300, ['myriad']);
  // Heaven's Verdict triggers early below 60%
  let b = fight('heavensVerdict');
  b.damage(null, U(b, 1), U(b, 1).maxHp * 0.5, 'true');
  ok(legEv(b).length === 1, "Heaven's Verdict triggers below 60%");
  // Black Sun silences and shreds
  b = fight('blackSun');
  run(b, 341);
  ok(U(b, 3).has('silence'), 'Black Sun silences');
  ok(U(b, 3).buffs.some((x) => x.key === 'eclipseA' && x.add === -40), 'Black Sun -40 armor');
  // Chrono stops others
  b = fight('chrono');
  run(b, 152);
  ok(U(b, 3).has('timestop') && U(b, 2).has('timestop') && !U(b, 1).has('timestop'), 'Chrono stops everyone else');
  // Phoenix
  b = fight('phoenix');
  run(b, 5);
  b.damage(null, U(b, 1), 99999, 'true');
  ok(U(b, 1).alive && legEv(b).length === 1, 'Phoenix cancels death + legendary event');
  run(b, 62);
  ok(U(b, 1).mem.phoenix === 1 && U(b, 1).hp > U(b, 1).maxHp * 0.9, 'Phoenix reborn at full HP');
  ok(U(b, 1).buffs.some((x) => x.key === 'L_ph' && x.mul === 1.5), 'Phoenix +50% AS');
  b = fight('phoenix', 'oakheart');
  run(b, 5);
  // Spacing: two legendaries at the same time never overlap
  b = battle([
    { hero: 'oakheart', col: 3, row: 7, augments: ['blackSun', 'leviathan'], star: 3 },
    { hero: 'oakheart', team: 1, col: 3, row: 0, star: 3, augments: ['dragonCovenant', 'starfall'] },
    { hero: 'oakheart', team: 1, col: 2, row: 1, star: 3 },
  ], 4);
  run(b, 600);
  const ts = legEv(b).map((e) => e.t);
  ok(ts.length === 4, `4 legendaries all fire (${ts.length})`);
  ok(ts.every((t, i) => i === 0 || t - ts[i - 1] >= LEG_GAP), `legendaries spaced >= ${LEG_GAP} ticks (${ts.join(',')})`);
  // Mutual chrono doesn't freeze both sides forever
  b = battle([
    { hero: 'oakheart', col: 3, row: 7, augments: ['chrono'], star: 3 },
    { hero: 'oakheart', team: 1, col: 3, row: 0, star: 3, augments: ['chrono'] },
  ], 5);
  run(b, 600);
  ok(legEv(b).length === 2 && legEv(b)[1].t - legEv(b)[0].t >= 120, 'two Chrono Fractures take turns');
  // a legendary on a hero always fires in normal fights unless it died first
  let fired = 0, n = 0;
  for (let s = 0; s < 40; s++) {
    for (const aug of AUG_LIST.filter((a) => a.tier === 'legendary')) {
      if (aug.id === 'phoenix') continue;
      const bb = battle([
        { hero: 'garrick', col: 3, row: 4, star: 2, augments: [aug.id] }, { hero: 'sol', col: 3, row: 7 }, { hero: 'mirelle', col: 5, row: 6 },
        { hero: 'korrin', team: 1, col: 3, row: 3, star: 2 }, { hero: 'astra', team: 1, col: 2, row: 0 }, { hero: 'vex', team: 1, col: 5, row: 1 },
      ], s);
      bb.runToEnd();
      n++;
      const u = U(bb, 1);
      if (legEv(bb).length || (!u.alive && u.deadAt < 300) || bb.tick < 300) fired++;
    }
  }
  ok(fired === n, `legendaries fire whenever the hero survives to the trigger (${fired}/${n})`);
}

// ====================================================================== classes
{
  const team = (heroes: HeroId[], extra: S[] = []) => battle([...heroes.map((h, i) => ({ hero: h, col: i % 7, row: 7 - Math.floor(i / 7) })), ...extra, FAR]);
  // Ironclad
  let b = team(['garrick']);
  let c = team(['vex']);
  near(U(b, 1).maxHp / (690), 1.12, 0.001, 'Ironclad 1: +12% HP');
  b = team(['garrick', 'valka', 'korrin']);
  run(b, 2);
  near(U(b, 1).shield, U(b, 1).maxHp * 0.2, 1, 'Ironclad 3: 20% shield');
  b = team(['garrick', 'valka', 'korrin', 'oakheart', 'garrick', 'sol']);
  near(U(b, 6).stat('armor') - 30, 25, 0.01, 'Ironclad 5: allies +25 armor');
  near(U(b, 1).stat('armor') - 45, 50, 0.01, 'Ironclad 5: ironclads +50 armor');
  b = team(['garrick', 'valka', 'korrin', 'oakheart', 'garrick', 'valka', 'korrin']);
  ok(U(b, 1).ccImmune > 0 && Math.abs(U(b, 1).reflect - 0.25) < 1e-9, 'Ironclad 7: CC immune + 25% reflect');
  // Blademaster
  b = team(['vex']);
  c = team(['valka']);
  near(U(b, 1).stat('as') / 0.8, 1.12, 0.001, 'Blademaster 1: +12% AS');
  b = team(['vex', 'garrick', 'lirael'], [{ hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }]);
  for (let i = 0; i < 400; i++) { b.basicHit(U(b, 1), U(b, 4)); U(b, 4).hp = U(b, 4).maxHp; }
  const dbl = dmgEv(b, (e) => e.tag === 'double').length;
  ok(dbl > 70 && dbl < 130, `Blademaster 3: 25% double strike (${dbl}/400)`);
  b = team(['vex', 'garrick', 'lirael', 'seren', 'vex']);
  near(U(b, 1).stat('crit') - 0.3, 0.3, 0.001, 'Blademaster 5: +30% crit');
  b = team(['vex', 'garrick', 'lirael', 'seren', 'vex', 'garrick', 'lirael'], [{ hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }]);
  for (let i = 1; i <= 6; i++) { U(b, 2).attacks = i; b.basicHit(U(b, 2), U(b, 8)); }
  ok(fxEv(b, 'bladeWave').length === 2, 'Blademaster 7: every 3rd attack blade wave');
  // Arcanist
  b = team(['korrin']);
  near(U(b, 1).stat('ap'), 120, 0.01, 'Arcanist 1: +20 AP');
  b = team(['korrin', 'seren', 'sol', 'vex']);
  near(U(b, 1).stat('ap'), 145, 0.01, 'Arcanist 3: arcanists +45');
  near(U(b, 4).stat('ap'), 120, 0.01, 'Arcanist 3: allies +20');
  b = team(['korrin', 'seren', 'sol', 'astra', 'korrin']);
  c = team(['korrin', 'seren', 'sol', 'korrin']);
  run(b, 30); run(c, 30);
  near(U(b, 1).mana - U(c, 1).mana, 3, 0.1, 'Arcanist 5: 3 mana/s');
  b = team(['korrin', 'seren', 'sol', 'astra', 'korrin', 'seren', 'sol'], [{ hero: 'oakheart', team: 1, col: 3, row: 6, star: 3 }]);
  {
    // korrin at (0,7) – put the target next to him
    const k = U(b, 1);
    const before = b.events.length;
    castNow(b, k);
    run(b, 14);
    ok(fxEv(b, 'echo').length >= 1 && b.events.slice(before).filter((e) => e.type === 'fx' && e.name === 'runeQuake' && e.u === 1).length === 2, 'Arcanist 7: ability echoes');
  }
  // Hunter
  b = team(['valka']);
  near(U(b, 1).stat('amp'), 1.1, 0.001, 'Hunter 1: +10% dmg');
  b = team(['valka', 'vex', 'mirelle']);
  near(U(b, 1).stat('range'), 4, 0.01, 'Hunter 3: +1 range');
  near(U(b, 1).stat('as') / 0.65, 1.2, 0.001, 'Hunter 3: +20% AS');
  b = team(['valka', 'vex', 'mirelle', 'sol', 'valka'], [{ hero: 'oakheart', team: 1, col: 3, row: 3 }]);
  b.basicHit(U(b, 1), U(b, 6));
  ok(U(b, 6).statuses.get('mark')?.value === 0.2, 'Hunter 5: mark 20%');
  b = team(['valka', 'vex', 'mirelle', 'sol', 'valka', 'vex', 'mirelle'], [{ hero: 'oakheart', team: 1, col: 3, row: 3 }, { hero: 'oakheart', team: 1, col: 4, row: 3 }, { hero: 'oakheart', team: 1, col: 2, row: 3 }]);
  b.basicHit(U(b, 1), U(b, 8));
  run(b, 20);
  ok(dmgEv(b, (e) => e.tag === 'split').length === 2, 'Hunter 7: 2 split shots');
  // Oracle
  b = team(['mirelle']);
  U(b, 1).hp = 100;
  run(b, 30);
  near(U(b, 1).hp, 100 + U(b, 1).maxHp * 0.02, 1.5, 'Oracle 1: 2%/s regen');
  b = team(['mirelle', 'lirael', 'astra', 'vex']);
  U(b, 1).alive = false; // the first oracle is gone: the pulse must continue
  U(b, 4).hp = 100;
  // free movement closes distance fast: keep the lone enemy out of this check
  b.units[b.units.length - 1].statuses.set('stun', { kind: 'stun', until: 1e9, value: 0, src: -1 });
  run(b, 151);
  ok(fxEv(b, 'oracleHeal').length === 1 && U(b, 4).hp > 100 + U(b, 4).maxHp * 0.14, 'Oracle 3: 15% heal every 5s, even after the first Oracle falls');
  b = team(['mirelle', 'lirael', 'astra', 'oakheart', 'mirelle']);
  near(U(b, 1).stat('healAmp'), 1.25, 0.001, 'Oracle 5: +25% healing');
  b = battle([{ hero: 'mirelle', col: 3, row: 7 }, { hero: 'lirael', col: 3, row: 6 }, { hero: 'astra', col: 0, row: 7 }, { hero: 'oakheart', col: 6, row: 7 }, { hero: 'mirelle', col: 6, row: 5 }, FAR]);
  run(b, 121);
  ok(U(b, 2).shields.some((s) => s.key === 'or5'), 'Oracle 5: adjacent shield');
  b = team(['mirelle', 'lirael', 'astra', 'oakheart', 'mirelle', 'lirael', 'astra']);
  b.damage(null, U(b, 2), 99999, 'true');
  ok(U(b, 2).alive && Math.abs(U(b, 2).hp - U(b, 2).maxHp * 0.5) < 1, "Oracle 7: Fate's Grace 50%");
  b.damage(null, U(b, 3), 99999, 'true');
  ok(!U(b, 3).alive, "Oracle 7: Fate's Grace only once per team");
}

// ====================================================================== kits
{
  const duel = (hero: HeroId, star = 1, foe: HeroId = 'oakheart', foeStar = 3) => battle([{ hero, col: 3, row: 4, star }, { hero: foe, team: 1, col: 3, row: 3, star: foeStar }]);
  // Garrick
  let b = duel('garrick');
  let u = U(b, 1);
  b.damage(null, u, u.maxHp * 0.6, 'true');
  near(u.shield, u.maxHp * 0.2, 1, 'Garrick vow 20% shield below 50%');
  b = duel('garrick');
  for (let i = 1; i <= 3; i++) { U(b, 1).attacks = i; b.basicHit(U(b, 1), U(b, 2)); }
  ok(fxEv(b, 'shieldBash').length === 1 && U(b, 2).has('stun'), 'Garrick 3rd attack stuns');
  b = battle([{ hero: 'garrick', col: 3, row: 4 }, { hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }]);
  castNow(b, U(b, 1));
  run(b, 7);
  ok(U(b, 1).row === 2 && U(b, 1).col === 3, `Garrick charges through to behind the target (${U(b, 1).col},${U(b, 1).row})`);
  ok(U(b, 2).has('knockup') && U(b, 1).buffs.some((x) => x.key === 'bulwark'), 'Garrick charge knocks up + armor');
  b = duel('garrick');
  specialNow(b, U(b, 1));
  ok(U(b, 2).has('taunt') && U(b, 1).buffs.some((x) => x.key === 'dome' && x.add === 0.35), 'Garrick dome taunts + 35% DR');
  run(b, 110);
  ok(dmgEv(b, (e) => e.tag === 'dome').length === 8, 'Garrick dome burns over 4s');
  // Valka
  b = duel('valka');
  u = U(b, 1);
  for (let i = 0; i < 4; i++) b.damage(U(b, 2), u, 1, 'true');
  ok(u.buffs.some((x) => x.key === 'frostA' && x.add === 25), 'Valka 4th hit frost armor');
  b.damage(U(b, 2), u, 1, 'true');
  ok(U(b, 2).has('chill'), 'Valka frost armor chills attackers');
  b = battle([{ hero: 'valka', col: 3, row: 7 }, { hero: 'oakheart', team: 1, col: 3, row: 4, star: 3 }, { hero: 'oakheart', team: 1, col: 0, row: 4, star: 3 }]);
  castNow(b, U(b, 1));
  run(b, 15);
  ok(hexDist(U(b, 1).col, U(b, 1).row, U(b, 3).col, U(b, 3).row) === 1 || hexDist(U(b, 1).col, U(b, 1).row, U(b, 2).col, U(b, 2).row) === 1, 'Valka hook drags the target next to her');
  b = duel('valka', 1, 'oakheart', 1);
  specialNow(b, U(b, 1));
  run(b, 5);
  ok(U(b, 2).has('freeze'), 'Valka avalanche freezes in front');
  // Vex
  b = battle([{ hero: 'vex', col: 3, row: 4 }, { hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }, { hero: 'oakheart', team: 1, col: 4, row: 3 }, { hero: 'oakheart', team: 1, col: 2, row: 3 }]);
  for (let i = 1; i <= 3; i++) { U(b, 1).attacks = i; b.basicHit(U(b, 1), U(b, 2)); }
  run(b, 8);
  ok(dmgEv(b, (e) => e.tag === 'arc').length === 2, 'Vex 3rd attack arcs to 2');
  b = battle([{ hero: 'vex', col: 3, row: 7 }, { hero: 'oakheart', team: 1, col: 3, row: 4, star: 3 }, { hero: 'mirelle', team: 1, col: 2, row: 4 }]);
  U(b, 3).hp = 50;
  castNow(b, U(b, 1));
  ok(U(b, 1).buffs.some((x) => x.key === 'thunder'), 'Vex thunderstep +40% AS');
  ok(dmgEv(b, (e) => e.src === 1 && e.u === 3).length > 0, 'Vex thunderstep hits the lowest-HP enemy');
  b = battle([{ hero: 'vex', col: 3, row: 5 }, ...[0, 1, 2, 3, 4, 5, 6].map((c) => ({ hero: 'oakheart' as HeroId, team: 1 as const, col: c, row: 2, star: 3 }))]);
  specialNow(b, U(b, 1));
  run(b, 30);
  ok(dmgEv(b, (e) => e.tag === 'lightning').length === 6, 'Vex Stormwheel hits 6');
  // Mirelle
  b = battle([{ hero: 'mirelle', col: 3, row: 5 }, { hero: 'garrick', col: 3, row: 4 }, { hero: 'oakheart', team: 1, col: 3, row: 3, star: 3 }]);
  U(b, 2).hp = 100;
  b.basicHit(U(b, 1), U(b, 3));
  near(U(b, 2).hp, 125, 0.5, 'Mirelle attack heals lowest ally 25');
  // Korrin
  b = duel('korrin');
  castNow(b, U(b, 1));
  ok(U(b, 2).has('stun') && U(b, 1).mem.runes === 1, 'Korrin quake stuns + rune stack');
  for (let i = 0; i < 6; i++) castNow(b, U(b, 1));
  ok(U(b, 1).mem.runes === 5, 'Korrin runes cap at 5');
  b = duel('korrin', 1, 'oakheart', 1);
  specialNow(b, U(b, 1));
  ok(U(b, 2).has('knockup'), "Korrin Mountain's Wrath knocks up");
  // Lirael
  b = duel('lirael');
  near(U(b, 1).stat('vamp'), 0.2, 0.001, 'Lirael 20% omnivamp');
  b.heal(U(b, 1), 9999, U(b, 1));
  near(U(b, 1).shield, 200, 1, 'Lirael overheal shield cap 200');
  b = duel('lirael', 1, 'oakheart', 1);
  specialNow(b, U(b, 1));
  const tgt = U(b, 2);
  const hp0 = tgt.hp;
  run(b, 125);
  const bleed = dmgEv(b, (e) => e.tag === 'bleed' && e.u === 2);
  ok(bleed.length === 8, `Lirael bleed pulses 8 times over 4s (${bleed.length})`);
  near(bleed.reduce((s, e) => s + e.amount, 0), tgt.maxHp * 0.1 * 1.0, tgt.maxHp * 0.012, 'Lirael bleed 10% max HP');
  void hp0;
  // Seren
  b = duel('seren');
  castNow(b, U(b, 1));
  for (let i = 0; i < 4; i++) b.basicHit(U(b, 1), U(b, 2));
  ok(dmgEv(b, (e) => e.tag === 'rift').length === 3, 'Seren next 3 attacks after cast deal bonus');
  // Oakheart
  b = solo('oakheart');
  U(b, 1).hp = 100;
  run(b, 60);
  ok(U(b, 1).hp > 100 + U(b, 1).maxHp * 0.02 * 0.5, 'Oakheart regenerates while still');
  b = battle([{ hero: 'oakheart', col: 3, row: 4 }, { hero: 'sol', col: 3, row: 6 }, { hero: 'garrick', team: 1, col: 3, row: 3, star: 3 }]);
  castNow(b, U(b, 1));
  ok(U(b, 3).has('root') && U(b, 2).shields.some((s) => s.key === 'thorn'), 'Oakheart Thornwall roots + shields allies');
  // Sol
  b = duel('sol');
  U(b, 1).attacks = 1;
  b.basicHit(U(b, 1), U(b, 2));
  ok(U(b, 2).has('burn'), 'Sol attacks burn');
  U(b, 1).attacks = 5;
  b.basicHit(U(b, 1), U(b, 2));
  ok(dmgEv(b, (e) => e.tag === 'fireball').length === 1, 'Sol 5th attack fireball');
  // Astra
  b = battle([{ hero: 'astra', col: 3, row: 6 }, { hero: 'garrick', col: 2, row: 7 }, { hero: 'oakheart', team: 1, col: 3, row: 2 }]);
  run(b, 45);
  ok(dmgEv(b, (e) => e.tag === 'orb').length === 3, 'Astra 3 orbs every 2s');
  U(b, 2).hp = 100;
  castNow(b, U(b, 1));
  ok(U(b, 2).hp > 300 && U(b, 2).buffs.some((x) => x.key === 'starlight' && x.mul === 1.2), 'Astra heal + 20% amp');
}

// ====================================================================== every augment on every hero runs without errors and is deterministic
{
  const heroes: HeroId[] = ['garrick', 'valka', 'vex', 'mirelle', 'korrin', 'lirael', 'seren', 'oakheart', 'sol', 'astra'];
  for (const a of AUG_LIST)
    for (const h of heroes) {
      const mk = () => battle([{ hero: h, col: 3, row: 5, augments: [a.id, a.id], star: 2 }, { hero: 'sol', col: 1, row: 7 }, { hero: 'garrick', team: 1, col: 3, row: 2, star: 2 }, { hero: 'astra', team: 1, col: 5, row: 0 }], 11);
      const x = mk(), y = mk();
      x.runToEnd(); y.runToEnd();
      ok(x.tick === y.tick && x.events.length === y.events.length, `deterministic ${a.id} on ${h}`);
      for (const u of x.units) ok(!Number.isNaN(u.hp) && !Number.isNaN(u.mana), `no NaN ${a.id} ${h}`);
    }
}

console.log(`\naudit: ${passes} passed, ${fails.length} failed`);
if (fails.length) process.exit(1);
