/**
 * Augments: picked at the end of every round (1 of 3, each card rerollable
 * once) and applied to ONE hero.
 *
 *  Bronze     trinkets: one clean stat.
 *  Silver     charms: a stat plus a small trigger, the three elements live here.
 *  Gold       relics: a trigger that changes how the hero fights.
 *  Prismatic  rule-benders.
 *  Legendary  a unique ultimate with a live in-battle cinematic
 *             (src/view/fx/legendary/<id>.ts).
 *
 * No trig in the sim: directions come from vectors and the DIR16 literals.
 */
import type { Battle, Unit } from '../sim/battle';
import { hd, reachOf, type P } from '../sim/hex';
import { enemiesOnSegment, pushAlong, pullToward } from '../sim/kits/util';

export type AugTier = 'bronze' | 'silver' | 'gold' | 'prismatic' | 'legendary';

export interface AugDef {
  id: string;
  name: string;
  tier: AugTier;
  desc: string;
  icon: string;
  /** k = unique key for this copy of the augment on this hero (copies stack) */
  apply: (b: Battle, u: Unit, k: string) => void;
}

export const TIER_INFO: Record<AugTier, { name: string; color: string; color2: string; rank: number }> = {
  bronze: { name: 'Bronze', color: '#d8925a', color2: '#7a4320', rank: 0 },
  silver: { name: 'Silver', color: '#d6e2f2', color2: '#6a7c98', rank: 1 },
  gold: { name: 'Gold', color: '#ffd45a', color2: '#b06a10', rank: 2 },
  prismatic: { name: 'Prismatic', color: '#9ef6ff', color2: '#c25cff', rank: 3 },
  legendary: { name: 'Legendary', color: '#ff8a3d', color2: '#ff2d55', rank: 4 },
};

/** permanent stat buff; unkeyed so two copies of the same augment stack */
const perm = (b: Battle, u: Unit, stat: Parameters<Battle['buff']>[1]['stat'], v: { add?: number; mul?: number }) => b.buff(u, { stat, ...v, dur: -1 });
/** legendary power scale by star */
const L = (u: Unit) => [1, 1.6, 2.6][u.star - 1];
const DOTS = new Set(['burn', 'bleed', 'poison']);
/** ability damage (not basic attacks, damage over time or reactions) */
const isAbility = (tag: string) => tag !== 'attack' && !DOTS.has(tag) && !tag.startsWith('x:');
const foesOf = (b: Battle, s: Unit) => b.units.filter((o) => o.alive && o.team !== s.team);
/** a hit that is caught: hand the damage back (from onDamaged, before the death check) */
const undo = (u: Unit, amt: number) => { u.hp = Math.min(u.maxHp, u.hp + amt); };
const CC = ['stun', 'freeze', 'knockup', 'root', 'taunt', 'silence', 'slow', 'chill'];

/**
 * A legendary that fires at `tick` (or earlier when `early` says so), once, and only when no other
 * cinematic is starting (Battle.legendaryReady spaces them). `fire` returns false to wait.
 */
function legendaryAt(u: Unit, tick: number, fire: (b: Battle, s: Unit) => boolean | void, early?: (b: Battle, s: Unit) => boolean) {
  let done = false, want = false;
  const go = (b: Battle, s: Unit) => {
    if (done || !s.alive || !b.legendaryReady() || !foesOf(b, s).length) return;
    if (fire(b, s) === false) return;
    done = true;
  };
  if (early) u.onDamaged.push((b, s) => { if (!want && s.alive && s.hp > 0 && early(b, s)) { want = true; go(b, s); } });
  u.onTick.push((b, s) => { if (want || b.tick >= tick) go(b, s); });
}

const list: AugDef[] = [
  // ============================================================ BRONZE: trinkets
  { id: 'oakheart', name: 'Oakheart Amulet', tier: 'bronze', icon: 'heart', desc: '+180 max Health.', apply: (b, u) => perm(b, u, 'hp', { add: 180 }) },
  { id: 'temperedPlate', name: 'Tempered Plate', tier: 'bronze', icon: 'shield', desc: '+30 Armor.', apply: (b, u) => perm(b, u, 'armor', { add: 30 }) },
  { id: 'hexweave', name: 'Hexweave Cloak', tier: 'bronze', icon: 'ward', desc: '+30 Magic Resist.', apply: (b, u) => perm(b, u, 'mr', { add: 30 }) },
  { id: 'honedEdge', name: 'Honed Edge', tier: 'bronze', icon: 'sword', desc: '+18% Attack Damage.', apply: (b, u) => perm(b, u, 'ad', { mul: 1.18 }) },
  { id: 'swiftstring', name: 'Swiftstring', tier: 'bronze', icon: 'bow', desc: '+18% Attack Speed.', apply: (b, u) => perm(b, u, 'as', { mul: 1.18 }) },
  { id: 'inkwell', name: 'Inkwell Charm', tier: 'bronze', icon: 'crystal', desc: '+20 Ability Power.', apply: (b, u) => perm(b, u, 'ap', { add: 20 }) },
  { id: 'falconEye', name: 'Falcon Eye', tier: 'bronze', icon: 'eye', desc: '+25% Critical Strike chance.', apply: (b, u) => perm(b, u, 'crit', { add: 0.25 }) },
  { id: 'dawnDew', name: 'Dawn Dew', tier: 'bronze', icon: 'mana', desc: 'Starts combat with +25 Mana.', apply: (b, u) => { u.mana += 25; } },
  { id: 'leechthorn', name: 'Leechthorn', tier: 'bronze', icon: 'fang', desc: '+12% Omnivamp: heals for 12% of all damage dealt.', apply: (b, u) => perm(b, u, 'vamp', { add: 0.12 }) },
  { id: 'warPaint', name: 'War Paint', tier: 'bronze', icon: 'banner', desc: '+10% damage dealt.', apply: (b, u) => perm(b, u, 'amp', { mul: 1.1 }) },
  { id: 'mossrunner', name: 'Mossrunner Boots', tier: 'bronze', icon: 'boot', desc: '+40% move speed and +12% Attack Speed.', apply: (b, u) => { perm(b, u, 'speed', { mul: 1.4 }); perm(b, u, 'as', { mul: 1.12 }); } },
  { id: 'cairnstone', name: 'Cairnstone', tier: 'bronze', icon: 'shield', desc: 'Starts combat with a 320 shield for 8s.', apply: (b, u, k) => b.schedule(1, () => { b.shieldUnit(u, 320, 8, u, 'a_cairn' + k); b.fx('augCairn', { u }); }) },
  { id: 'tidebloom', name: 'Tidebloom', tier: 'bronze', icon: 'heart', desc: 'Regenerates 1.2% of max Health per second.', apply: (b, u) => u.onTick.push((b, s) => { if (b.tick % 15 === 0 && s.hp < s.maxHp) b.heal(s, s.maxHp * 0.006, s); }) },

  // ============================================================ SILVER: charms
  // the three elements: an ally's different element on the same foe sets off a reaction (Melt, Shatter, Blight)
  { id: 'kindling', name: 'Kindling', tier: 'silver', icon: 'flame', desc: 'Fire. Attacks Burn the target for 3% of its max Health per second for 3s.', apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive) b.status(t, 'burn', 3, t.maxHp * 0.03, s.uid); }) },
  { id: 'rimetip', name: 'Rimetip', tier: 'silver', icon: 'snow', desc: 'Frost. Attacks Chill the target (-25% Attack Speed) and deal +30 magic damage.', apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive) { b.status(t, 'chill', 2, 0, s.uid); b.damage(s, t, 30, 'magic', { tag: 'rime' }); } }) },
  { id: 'viperOil', name: 'Viper Oil', tier: 'silver', icon: 'fang', desc: 'Venom. Attacks Poison the target for 28 damage per second for 3s (scales with star level).', apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive) b.status(t, 'poison', 3, 28 * s.star, s.uid); }) },
  {
    id: 'secondBreath', name: 'Second Breath', tier: 'silver', icon: 'heart', desc: 'The first time this hero falls below 40% Health, it heals 24% of max Health.',
    apply: (b, u) => {
      let used = false;
      u.onDamaged.push((b, s) => { if (!used && s.alive && s.hp > 0 && s.hp < s.maxHp * 0.4) { used = true; b.heal(s, s.maxHp * 0.24, s); b.fx('augBreath', { u: s }); } });
    },
  },
  { id: 'headsman', name: "Headsman's Axe", tier: 'silver', icon: 'axe', desc: 'Deals 30% more damage to enemies below 40% Health.', apply: (b, u) => u.onDealt.push((b, s, t, amt) => { if (t.alive && t.hp < t.maxHp * 0.4) b.damage(s, t, amt * 0.3, 'true', { tag: 'x:exec', noVamp: true }); }) },
  { id: 'openingVolley', name: 'Opening Volley', tier: 'silver', icon: 'bolt', desc: '+50% Attack Speed for the first 5s of combat.', apply: (b, u, k) => b.buff(u, { stat: 'as', mul: 1.5, dur: 5, key: 'a_volley' + k }) },
  {
    id: 'resonance', name: 'Resonance', tier: 'silver', icon: 'rune', desc: 'Each cast grants +30 Ability Power for the rest of combat (stacks).',
    apply: (b, u, k) => {
      let n = 0;
      u.onCast.push((b, s) => { n++; b.buff(s, { stat: 'ap', add: 30 * n, dur: -1, key: 'a_reso' + k }); b.fx('augResonance', { u: s, data: { n } }); });
    },
  },
  {
    id: 'momentum', name: 'Momentum', tier: 'silver', icon: 'swords', desc: 'Each attack on the same target grants +9% Attack Speed (up to 6 stacks). Switching targets resets it.',
    apply: (b, u, k) => {
      let on = -1, n = 0;
      u.onAttackHit.push((b, s, t) => {
        if (t.uid !== on) { on = t.uid; n = 0; }
        if (n < 6) n++;
        b.buff(s, { stat: 'as', mul: 1 + 0.09 * n, dur: 3, key: 'a_mom' + k });
        if (n === 6) b.fx('augMomentum', { u: s });
      });
    },
  },
  { id: 'brambleMail', name: 'Bramble Mail', tier: 'silver', icon: 'thorn', desc: '+20 Armor. Reflects 18% of damage taken.', apply: (b, u) => { perm(b, u, 'armor', { add: 20 }); u.reflect += 0.18; } },
  { id: 'manaTide', name: 'Mana Tide', tier: 'silver', icon: 'mana', desc: 'Gains 4 Mana per second.', apply: (b, u) => u.onTick.push((b, s) => { if (!s.action || s.action.slot !== 'cast') s.mana = Math.min(s.stat('mana'), s.mana + 4 / 30); }) },
  {
    id: 'lanternWard', name: 'Lantern Ward', tier: 'silver', icon: 'ward', desc: 'Casting shields the most injured ally for 15% of its max Health for 4s.',
    apply: (b, u, k) => u.onCast.push((b, s) => { const a = b.lowestAlly(s) ?? s; b.shieldUnit(a, a.maxHp * 0.15, 4, s, 'a_lantern' + k); b.fx('augLantern', { u: s, target: a }); }),
  },
  {
    id: 'rallyingHorn', name: 'Rallying Horn', tier: 'silver', icon: 'banner', desc: 'When this hero uses its Special, allies within 3 hexes gain +30% Attack Speed and +20% damage for 4s.',
    apply: (b, u, k) => u.onSpecial.push((b, s) => {
      b.fx('augHorn', { u: s, x: s.x, z: s.z });
      for (const a of b.alliesNear(s, s, 3)) { b.buff(a, { stat: 'as', mul: 1.3, dur: 4, key: 'a_hornS' + k }); b.buff(a, { stat: 'amp', mul: 1.2, dur: 4, key: 'a_hornD' + k }); }
    }),
  },
  {
    id: 'featherstep', name: 'Featherstep', tier: 'silver', icon: 'wings', desc: 'Every 4s, the next attack aimed at this hero misses.',
    apply: (b, u) => {
      let ready = 0;
      u.onDamaged.push((b, s, src, amt) => {
        if (!src || src.team === s.team || b.tick < ready || !s.alive || b.hitTag !== 'attack') return;
        ready = b.tick + 120;
        undo(s, amt);
        b.fx('augFeather', { u: s, target: src.uid });
      });
    },
  },

  // ============================================================ GOLD: relics
  {
    id: 'guardianFeather', name: 'Guardian Feather', tier: 'gold', icon: 'wings', desc: 'The first time this hero would die, it is held in a halo for 2s and returns with 25% Health.',
    apply: (b, u) => {
      let used = false;
      u.beforeDeath.push((b, s) => {
        if (used) return false;
        used = true;
        s.hp = 1;
        b.status(s, 'untargetable', 2, 0, s.uid);
        b.hold(s, 2, s.uid);
        b.fx('augHalo', { u: s, data: { dur: 2 } });
        b.schedule(60, () => { if (s.alive) b.heal(s, s.maxHp * 0.25, s); });
        return true;
      });
    },
  },
  {
    id: 'thunderSeal', name: 'Thunder Seal', tier: 'gold', icon: 'bolt', desc: 'Every 3rd attack calls lightning on the target for 190% AD magic damage, arcing to one more enemy for 90%.',
    apply: (b, u) => {
      let n = 0;
      u.onAttackHit.push((b, s, t) => {
        n++;
        if (n % 3 || !t.alive) return;
        b.fx('augThunder', { u: s, target: t });
        b.damage(s, t, s.stat('ad') * 1.9, 'magic', { tag: 'thunder' });
        const m = b.enemies(s).filter((e) => e !== t).sort((a, c) => hd(a, t) - hd(c, t) || a.uid - c.uid)[0];
        if (m) { b.fx('augArc', { u: t, target: m }); b.damage(s, m, s.stat('ad') * 0.9, 'magic', { tag: 'thunder' }); }
      });
    },
  },
  {
    id: 'crimsonOath', name: 'Crimson Oath', tier: 'gold', icon: 'fang', desc: '+25% Omnivamp. Overhealing becomes a shield (up to 40% max Health).',
    apply: (b, u) => {
      perm(b, u, 'vamp', { add: 0.25 });
      u.onHealed.push((b, s, _h, over) => {
        if (over <= 1) return;
        const cur = s.shields.find((x) => x.key === 'a_oath');
        const amt = Math.min(s.maxHp * 0.4, (cur?.amt ?? 0) + over);
        s.shields = s.shields.filter((x) => x.key !== 'a_oath');
        s.shields.push({ amt, until: b.tick + 180, key: 'a_oath' });
      });
    },
  },
  {
    id: 'echoStrike', name: 'Echo Strike', tier: 'gold', icon: 'swords', desc: 'Attacks have a 55% chance to strike a second time.',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive && b.rng.chance(0.55)) { b.damage(s, t, s.stat('ad'), 'phys', { attack: true, tag: 'echo' }); b.fx('augEcho', { u: s, target: t }); } }),
  },
  { id: 'brimmingChalice', name: 'Brimming Chalice', tier: 'gold', icon: 'mana', desc: 'After casting, refunds 80% of max Mana.', apply: (b, u) => u.onCast.push((b, s) => { s.mana = Math.max(s.mana, s.stat('mana') * 0.8); b.fx('augChalice', { u: s }); }) },
  {
    id: 'ironbloom', name: 'Ironbloom', tier: 'gold', icon: 'crown', desc: 'Each hit taken or attack made grants +2 Armor, +2 Magic Resist and +2% damage (up to 12 stacks).',
    apply: (b, u, k) => {
      let n = 0;
      const add = (b: Battle, s: Unit) => {
        if (n >= 12) return;
        n++;
        b.buff(s, { stat: 'armor', add: 2 * n, dur: -1, key: 'a_ibA' + k });
        b.buff(s, { stat: 'mr', add: 2 * n, dur: -1, key: 'a_ibM' + k });
        b.buff(s, { stat: 'amp', mul: 1 + 0.02 * n, dur: -1, key: 'a_ibD' + k });
        if (n === 12) b.fx('augIronbloom', { u: s });
      };
      u.onDamaged.push((b, s) => add(b, s));
      u.onAttackHit.push((b, s) => add(b, s));
    },
  },
  { id: 'kindledSpirit', name: 'Kindled Spirit', tier: 'gold', icon: 'star', desc: 'The Special gauge starts at 30%.', apply: (b, u) => { u.special = Math.max(u.special, 30); } },
  {
    id: 'frenzy', name: 'Frenzy', tier: 'gold', icon: 'skull', desc: '+20% Attack Speed. Takedowns grant +60% Attack Speed for 5s and heal 25% of max Health.',
    apply: (b, u, k) => { perm(b, u, 'as', { mul: 1.2 }); u.onKill.push((b, s) => { b.buff(s, { stat: 'as', mul: 1.6, dur: 5, key: 'a_frenzy' + k }); b.heal(s, s.maxHp * 0.25, s); b.fx('augFrenzy', { u: s }); }); },
  },
  {
    id: 'quakestep', name: 'Quakestep', tier: 'gold', icon: 'fist', desc: 'Casting knocks up nearby enemies for 0.6s and deals 220 magic damage (scales with star level).',
    apply: (b, u) => u.onCast.push((b, s) => { b.fx('augQuake', { u: s, x: s.x, z: s.z }); for (const e of b.enemiesNear(s, s, 1)) { b.damage(s, e, 220 * s.star, 'magic', { tag: 'quake' }); b.status(e, 'knockup', 0.6, 0, s.uid); } }),
  },
  {
    id: 'bulwarkBanner', name: 'Bulwark Banner', tier: 'gold', icon: 'banner', desc: 'At combat start, allies within 2 hexes gain a 210 shield (scales with star level) for 8s.',
    apply: (b, u, k) => b.schedule(2, () => { b.fx('augBulwark', { u, x: u.x, z: u.z }); for (const a of b.alliesNear(u, u, 2)) b.shieldUnit(a, 210 * u.star, 8, u, 'a_bulwark' + u.uid + k); }),
  },
  {
    id: 'predatorMark', name: "Predator's Mark", tier: 'gold', icon: 'eye', desc: 'Every 3rd attack Marks the target: it takes 20% more damage from every source for 4s.',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive && s.attacks % 3 === 0) { b.status(t, 'mark', 4, 0.2, s.uid); b.fx('augMark', { u: s, target: t }); } }),
  },
  {
    id: 'soulLantern', name: 'Soul Lantern', tier: 'gold', icon: 'flame', desc: "35% of this hero's ability damage heals the most injured ally.",
    apply: (b, u) => u.onDealt.push((b, s, _t, amt, _d, tag) => { if (!isAbility(tag)) return; const a = b.lowestAlly(s); if (a && a.hp < a.maxHp) { b.heal(a, amt * 0.35, s); if (b.tick >= (s.mem.soulFx ?? 0)) { s.mem.soulFx = b.tick + 20; b.fx('augSoul', { u: s, target: a }); } } }),
  },
  {
    id: 'redRage', name: 'Red Rage', tier: 'gold', icon: 'skull', desc: 'The first time this hero drops below 35% Health, it gains +80% Attack Speed and 30% Omnivamp for the rest of combat.',
    apply: (b, u, k) => {
      let on = false;
      u.onDamaged.push((b, s) => {
        if (on || !s.alive || s.hp <= 0 || s.hp >= s.maxHp * 0.35) return;
        on = true;
        b.buff(s, { stat: 'as', mul: 1.8, dur: -1, key: 'a_rageS' + k });
        b.buff(s, { stat: 'vamp', add: 0.3, dur: -1, key: 'a_rageV' + k });
        b.fx('augRage', { u: s });
      });
    },
  },
  {
    id: 'runeblade', name: 'Runeblade', tier: 'gold', icon: 'swords', desc: 'After casting, the next 3 attacks deal bonus magic damage equal to 60 (scales with star level) + 60% Ability Power.',
    apply: (b, u, k) => {
      const key = 'rb' + k;
      u.onCast.push((b, s) => { s.mem[key] = 3; b.fx('augRunes', { u: s }); });
      u.onAttackHit.push((b, s, t) => {
        if (!(s.mem[key] > 0) || !t.alive) return;
        s.mem[key]--;
        b.damage(s, t, 60 * s.star + s.stat('ap') * 0.6, 'magic', { tag: 'runeblade' });
        b.fx('augRuneHit', { u: s, target: t });
      });
    },
  },
  {
    id: 'shadowstep', name: 'Shadowstep', tier: 'gold', icon: 'eclipse', desc: 'Every 5s, steps through the shadows behind the weakest enemy within 4 hexes. The next attack is a guaranteed critical strike, and it deals +30% damage for 3s.',
    apply: (b, u) => {
      let next = 60;
      u.onTick.push((b, s) => {
        if (b.tick < next || !s.alive || s.cc || s.motion || s.action?.locked) return;
        const prey = b.enemies(s).filter((e) => hd(s, e) <= 4).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp || a.uid - c.uid)[0];
        if (!prey) return;
        next = b.tick + 150;
        const dx = prey.x - s.x, dz = prey.z - s.z, l = Math.sqrt(dx * dx + dz * dz) || 1;
        b.fx('augShadowOut', { u: s, x: s.x, z: s.z });
        b.moveTo(s, prey.x + (dx / l) * (prey.rad + s.rad + 0.1), prey.z + (dz / l) * (prey.rad + s.rad + 0.1), 'blink', 0.15);
        b.face(s, prey.x, prey.z);
        s.target = prey.uid;
        s.mem.shadowCrit = 1;
        b.buff(s, { stat: 'crit', add: 1, dur: 3, key: 'a_shadowC' });
        b.buff(s, { stat: 'amp', mul: 1.3, dur: 3, key: 'a_shadowA' });
        b.schedule(5, () => b.fx('augShadowIn', { u: s, x: s.x, z: s.z }));
      });
      u.onAttackHit.push((b, s) => { if (s.mem.shadowCrit) { s.mem.shadowCrit = 0; s.buffs = s.buffs.filter((x) => x.key !== 'a_shadowC'); } });
    },
  },
  {
    id: 'mirrorWard', name: 'Mirror Ward', tier: 'gold', icon: 'ward', desc: 'Every 6s, the next magic hit on this hero is blocked and 60% of it is thrown back at the caster.',
    apply: (b, u) => {
      let ready = 30;
      u.onDamaged.push((b, s, src, amt, d) => {
        if (d !== 'magic' || !src || src.team === s.team || b.tick < ready || !s.alive || amt < 20) return;
        ready = b.tick + 180;
        undo(s, amt);
        b.fx('augMirror', { u: s, target: src.uid });
        if (src.alive) b.damage(s, src, amt * 0.6, 'magic', { tag: 'x:mirror', noVamp: true });
      });
    },
  },

  // ============================================================ PRISMATIC: rule-benders
  {
    id: 'twinSouls', name: 'Twin Souls', tier: 'prismatic', icon: 'twin', desc: 'This hero can use its Special twice per combat, and the gauge charges 80% faster.',
    apply: (b, u) => { u.specialMax = 2; u.onTick.push((b, s) => { if (s.specialUsed < s.specialMax) s.special = Math.min(100, s.special + (6.5 * 0.8) / 30); }); },
  },
  {
    id: 'mirrorRite', name: 'Mirror Rite', tier: 'prismatic', icon: 'rune', desc: 'Every ability is recast 0.4s later at 90% power.',
    apply: (b, u) => {
      let echoing = false;
      u.onCast.push((b, s) => {
        if (echoing) return;
        b.schedule(12, () => {
          const kit = KITS_LATE.k?.[s.hero];
          if (!s.alive || !kit || !b.enemies(s).length) return;
          echoing = true;
          const prev = s.mem.power ?? 1;
          s.mem.power = 0.9;
          b.fx('augRite', { u: s });
          // re-pick the target the way the ability would (healers aim at allies, not at the attack target)
          const target = kit.castTarget ? kit.castTarget(b, s) : s.target;
          const t = b.byId.get(target);
          kit.cast(b, s, { slot: 'cast', start: b.tick, impact: b.tick, end: b.tick, target, fired: true, tx: t?.x ?? s.x, tz: t?.z ?? s.z, variant: 0, locked: false });
          s.mem.power = prev;
          echoing = false;
        });
      });
    },
  },
  {
    id: 'splitshot', name: 'Splitshot', tier: 'prismatic', icon: 'split', desc: 'Attacks bounce to 2 more enemies for 90% damage.',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => {
      let prev = t;
      const hit = [t];
      for (let i = 0; i < 2; i++) {
        const n = b.enemies(s).filter((e) => !hit.includes(e)).sort((a, c) => hd(a, prev) - hd(c, prev) || a.uid - c.uid)[0];
        if (!n) break;
        hit.push(n);
        const from = prev;
        b.schedule(3 + i * 3, () => { b.fx('augSplit', { u: from, target: n }); if (n.alive) b.damage(s, n, s.stat('ad') * 0.9, 'phys', { tag: 'split' }); });
        prev = n;
      }
    }),
  },
  { id: 'giantform', name: 'Giantform', tier: 'prismatic', icon: 'crown', desc: 'Grows huge: +35% max Health, +15% damage, immune to crowd control. -10% Attack Speed.', apply: (b, u) => { perm(b, u, 'hp', { mul: 1.35 }); perm(b, u, 'amp', { mul: 1.15 }); perm(b, u, 'as', { mul: 0.9 }); u.ccImmune++; u.mem.giant = 1; } },
  {
    id: 'deathlessVow', name: 'Deathless Vow', tier: 'prismatic', icon: 'skull', desc: 'The first time this hero would die, it cannot die for 3s, then heals 20% of max Health.',
    apply: (b, u) => {
      let state = 0; // 0 unused, 1 deathless, 2 spent
      u.beforeDeath.push((b, s) => {
        if (state === 2) return false;
        if (state === 1) return true;
        state = 1;
        s.hp = 1;
        b.fx('augVow', { u: s, data: { dur: 3 } });
        b.schedule(90, () => { state = 2; if (s.alive) b.heal(s, s.maxHp * 0.2, s); });
        return true;
      });
    },
  },
  {
    id: 'corpseBloom', name: 'Corpse Bloom', tier: 'prismatic', icon: 'burst', desc: 'Enemies this hero kills burst for 85% of their max Health as magic damage to enemies within 2 hexes.',
    apply: (b, u) => u.onKill.push((b, s, v) => { b.fx('augBloom', { u: s, x: v.x, z: v.z }); for (const e of b.enemiesNear(s, v, 2)) b.damage(s, e, v.maxHp * 0.85, 'magic', { tag: 'bloom' }); }),
  },
  { id: 'quicksilver', name: 'Quicksilver', tier: 'prismatic', icon: 'clock', desc: '+50% Attack Speed and +40% move speed. Mana costs are 25% lower.', apply: (b, u) => { perm(b, u, 'as', { mul: 1.5 }); perm(b, u, 'speed', { mul: 1.4 }); perm(b, u, 'mana', { mul: 0.75 }); } },
  {
    id: 'prismLance', name: 'Prism Lance', tier: 'prismatic', icon: 'prism', desc: 'Casting also fires a prismatic beam through the target: 250 magic damage (scales with star level) to every enemy in the line.',
    apply: (b, u) => u.onCast.push((b, s) => {
      const t0 = b.byId.get(s.target);
      const t = t0 && t0.targetable && t0.team !== s.team ? t0 : b.nearestEnemy(s);
      if (!t) return;
      const dx = t.x - s.x, dz = t.z - s.z, l = Math.hypot(dx, dz) || 1;
      b.fx('augPrism', { u: s, x: s.x, z: s.z, data: { fx: dx / l, fz: dz / l } });
      for (const e of b.enemies(s)) {
        const ex = e.x - s.x, ez = e.z - s.z;
        const along = (ex * dx + ez * dz) / l, across = Math.abs(ex * dz - ez * dx) / l;
        if (along > 0 && across < 0.7) b.damage(s, e, 250 * s.star * (s.stat('ap') / 100), 'magic', { tag: 'prism' });
      }
    }),
  },
  {
    id: 'skyfallHeart', name: 'Skyfall Heart', tier: 'prismatic', icon: 'star', desc: 'Whenever this hero casts, 4 shooting stars strike random enemies for 150 magic damage each (scales with star level).',
    apply: (b, u) => u.onCast.push((b, s) => {
      for (let i = 0; i < 4; i++) b.schedule(4 + i * 4, () => {
        const foes = b.enemies(s);
        if (!foes.length || !s.alive) return;
        const t = foes[b.rng.int(foes.length)];
        b.fx('augSkyfall', { u: s, target: t, data: { i } });
        b.damage(s, t, 150 * s.star * (s.stat('ap') / 100), 'magic', { tag: 'skyfall' });
      });
    }),
  },
  {
    id: 'sunAegis', name: 'Sun Aegis', tier: 'prismatic', icon: 'wings', desc: 'Every 5s, gains a shield worth 25% of max Health for 3s and shrugs off stuns, freezes and roots.',
    apply: (b, u, k) => {
      let next = 60;
      u.onTick.push((b, s) => {
        if (b.tick < next) return;
        next = b.tick + 150;
        b.shieldUnit(s, s.maxHp * 0.25, 3, s, 'a_sun' + k);
        for (const st of ['stun', 'freeze', 'root']) if (s.statuses.get(st)?.src !== s.uid) s.statuses.delete(st);
        b.fx('augSun', { u: s });
      });
    },
  },
  {
    id: 'redHarvest', name: 'Red Harvest', tier: 'prismatic', icon: 'eclipse', desc: 'All allies gain 10% Omnivamp, this hero 25%. Every takedown by this hero heals all allies for 8% of their max Health.',
    apply: (b, u, k) => {
      b.schedule(1, () => {
        for (const a of b.allies(u)) if (a !== u) b.buff(a, { stat: 'vamp', add: 0.1, dur: -1, key: 'a_harvest' });
        b.buff(u, { stat: 'vamp', add: 0.25, dur: -1, key: 'a_harvestS' + k });
        b.fx('augHarvest', { u });
      });
      u.onKill.push((b, s) => { b.fx('augHarvest', { u: s }); for (const a of b.allies(s)) b.heal(a, a.maxHp * 0.08, s); });
    },
  },
  {
    id: 'hourglass', name: 'Hourglass of Ash', tier: 'prismatic', icon: 'clock', desc: 'Once, when this hero drops below 25% Health, time turns back for it: it returns to its Health from 3s ago and is cleansed.',
    apply: (b, u) => {
      const hist: number[] = [];
      let used = false;
      u.onTick.push((b, s) => { if (b.tick % 6 === 0) { hist.push(s.hp); if (hist.length > 16) hist.shift(); } });
      const rewind = (b: Battle, s: Unit) => {
        used = true;
        const back = Math.max(s.maxHp * 0.25, hist[0] ?? s.hp);
        s.hp = Math.max(s.hp, Math.min(s.maxHp, back));
        for (const st of CC) s.statuses.delete(st);
        for (const st of DOTS) s.statuses.delete(st);
        b.fx('augHourglass', { u: s });
      };
      u.onDamaged.push((b, s) => { if (!used && s.alive && s.hp < s.maxHp * 0.25) rewind(b, s); });
      u.beforeDeath.push((b, s) => { if (used) return false; rewind(b, s); return s.hp > 0; });
    },
  },

  // ============================================================ LEGENDARY (live cinematic)
  // Every legendary waits for b.legendaryReady(), so two cinematics never start on top of each other.
  {
    id: 'firstForge', name: 'Hammer of the First Forge', tier: 'legendary', icon: 'hammer',
    desc: 'At 6s, a colossal hammer falls on the densest enemy group: 380 magic damage and a 1.5s stun within 2 hexes, then the ground stays molten and Burns. Nearby allies are tempered: +30 Armor and Magic Resist.',
    apply: (b, u) => legendaryAt(u, 180, (b, s) => {
      const c = b.bestCluster(s, 2);
      const at: P = { x: c.x, z: c.z };
      b.legendary(s, 'firstForge', at.x, at.z);
      b.schedule(38, () => {
        for (const e of foesOf(b, s)) {
          if (b.wd(e, at) > reachOf(2)) continue;
          b.damage(s, e, 380 * L(s), 'magic', { tag: 'forge' });
          b.status(e, 'stun', 1.5, 0, s.uid);
          const dx = e.x - at.x, dz = e.z - at.z;
          if (dx * dx + dz * dz > 0.04) pushAlong(b, e, dx, dz, 0.6, 0.25);
        }
        for (const a of b.alliesNear(s, at, 3.5)) { b.buff(a, { stat: 'armor', add: 30, dur: -1, key: 'a_tempered' }); b.buff(a, { stat: 'mr', add: 30, dur: -1, key: 'a_temperedM' }); }
        for (const a of b.alliesNear(s, s, 2)) { b.buff(a, { stat: 'armor', add: 30, dur: -1, key: 'a_tempered' }); b.buff(a, { stat: 'mr', add: 30, dur: -1, key: 'a_temperedM' }); }
      });
      for (let i = 0; i < 4; i++) b.schedule(58 + i * 20, () => {
        for (const e of b.enemiesNear(s, at, 2)) b.status(e, 'burn', 2, e.maxHp * 0.03 * Math.min(2, L(s)), s.uid);
      });
    }),
  },
  {
    id: 'lanternNight', name: 'Night of a Hundred Lanterns', tier: 'legendary', icon: 'lantern',
    desc: 'At 7s, night falls and a hundred lanterns rise from your team. Allies heal 25% of max Health and gain +25% Attack Speed for 6s, then 16 lanterns dive into enemies for 95 magic damage each and set them Burning.',
    apply: (b, u) => legendaryAt(u, 210, (b, s) => {
      b.legendary(s, 'lanternNight', s.x, s.z, { side: s.team });
      b.schedule(34, () => {
        for (const a of b.allies(s)) { b.heal(a, a.maxHp * 0.25, s); b.buff(a, { stat: 'as', mul: 1.25, dur: 6, key: 'a_lanterns' }); }
      });
      // each lantern is picked 8 ticks before it lands, so the dive can be seen falling
      for (let i = 0; i < 16; i++) b.schedule(34 + i * 4, () => {
        const foes = foesOf(b, s).filter((o) => o.targetable).sort((a, c) => a.uid - c.uid);
        if (!foes.length) return;
        const t = foes[(i * 5 + b.rng.int(3)) % foes.length];
        b.fx('lanternDive', { u: s, target: t, data: { i } });
        b.schedule(8, () => {
          if (!t.alive) return;
          b.damage(s, t, 95 * L(s), 'magic', { tag: 'lantern' });
          b.status(t, 'burn', 2, t.maxHp * 0.02, s.uid);
        });
      });
    }),
  },
  {
    id: 'heavenBrush', name: 'The Heavenly Brushstroke', tier: 'legendary', icon: 'brush',
    desc: 'At 7s, a brush the size of the sky paints three strokes of ink through the enemy formation: 300 magic damage and a slow on every enemy each stroke touches. Then the strokes seal: every inked enemy takes 15% of its max Health as true damage and is stunned for 1s.',
    apply: (b, u) => legendaryAt(u, 210, (b, s) => {
      const c = b.bestCluster(s, 2.5);
      b.legendary(s, 'heavenBrush', c.x, c.z);
      // three strokes: across, and the two diagonals (screen-wide, centred on the cluster)
      const STROKES: [number, number][] = [[1, 0], [0.7071, 0.7071], [0.7071, -0.7071]];
      const inked = new Set<Unit>();
      STROKES.forEach(([dx, dz], i) => b.schedule(36 + i * 12, () => {
        for (const e of enemiesOnSegment(b, s, c.x - dx * 4.5, c.z - dz * 4.5, c.x + dx * 4.5, c.z + dz * 4.5, 0.8)) {
          b.damage(s, e, 300 * L(s), 'magic', { tag: 'brush' });
          b.status(e, 'slow', 2.5, 0, s.uid);
          inked.add(e);
        }
      }));
      b.schedule(92, () => {
        for (const e of inked) {
          if (!e.alive) continue;
          b.damage(s, e, e.maxHp * 0.15 * Math.min(2, L(s)), 'true', { tag: 'seal' });
          b.status(e, 'stun', 1, 0, s.uid);
        }
      });
    }),
  },
  {
    id: 'auroraCrown', name: 'Crown of the Aurora', tier: 'legendary', icon: 'snow',
    desc: 'When this hero first falls below 50% Health (or at 9s), the aurora opens. Ice spires burst under every enemy: 130 magic damage and Frozen for 1.2s, while allies gain a shield of 16% of max Health. Then the spires shatter for 6% of max Health + 100 magic damage.',
    apply: (b, u) => legendaryAt(u, 270, (b, s) => {
      b.legendary(s, 'auroraCrown', 0, 0, { side: s.team });
      b.schedule(36, () => {
        for (const a of b.allies(s)) b.shieldUnit(a, a.maxHp * 0.16, 5, s, 'a_aurora');
        for (const e of foesOf(b, s)) { b.damage(s, e, 130 * L(s), 'magic', { tag: 'aurora' }); b.status(e, 'freeze', 1.2, 0, s.uid); }
      });
      b.schedule(90, () => {
        for (const e of foesOf(b, s)) b.damage(s, e, e.maxHp * 0.06 * Math.min(2, L(s)) + 100 * L(s), 'magic', { tag: 'auroraShatter' });
      });
    }, (b, s) => s.hp < s.maxHp * 0.5),
  },
  {
    id: 'greatBell', name: 'Toll of the Great Bell', tier: 'legendary', icon: 'bell',
    desc: 'At 6.5s, a temple bell the size of a tower drops onto the enemy line and tolls three times. Each toll deals 100 magic damage to enemies within 3 hexes and stuns them, while every ally is cleansed and heals 8% of max Health.',
    apply: (b, u) => legendaryAt(u, 195, (b, s) => {
      const c = b.bestCluster(s, 3);
      const at: P = { x: c.x, z: c.z };
      b.legendary(s, 'greatBell', at.x, at.z);
      [36, 64, 92].forEach((tk, i) => b.schedule(tk, () => {
        for (const e of foesOf(b, s)) {
          if (b.wd(e, at) > reachOf(3)) continue;
          b.damage(s, e, 100 * L(s) * (i === 2 ? 1.5 : 1), 'magic', { tag: 'bell' });
          b.status(e, 'stun', i === 2 ? 0.8 : 0.4, 0, s.uid);
        }
        for (const a of b.allies(s)) { for (const st of CC) a.statuses.delete(st); for (const st of DOTS) a.statuses.delete(st); b.heal(a, a.maxHp * 0.08, s); }
      }));
    }),
  },
  {
    id: 'drownedMoon', name: 'Tide of the Drowned Moon', tier: 'legendary', icon: 'moon',
    desc: 'At 8s, a drowned moon rises over the enemy side and the tide comes in. Three waves crash over every enemy: 170 magic damage, Chill and a shove back each, and every ally gains 15 Mana per wave.',
    apply: (b, u) => legendaryAt(u, 240, (b, s) => {
      b.legendary(s, 'drownedMoon', 0, 0, { side: s.team });
      // the moon sets behind the enemy team; waves roll from our side toward it
      const dz = s.team === 0 ? -1 : 1;
      [40, 60, 80].forEach((tk, i) => b.schedule(tk, () => {
        for (const e of foesOf(b, s)) {
          b.damage(s, e, 170 * L(s) * (i === 2 ? 1.3 : 1), 'magic', { tag: 'tide' });
          b.status(e, 'chill', 3, 0, s.uid);
          if (i < 2) pushAlong(b, e, 0, dz, 0.5, 0.3);
          else b.status(e, 'root', 1, 0, s.uid);
        }
        for (const a of b.allies(s)) a.mana = Math.min(a.stat('mana'), a.mana + 15);
      }));
    }),
  },

  // ------------------------------------------------------------ returning legendaries (reforged for the new roster)
  {
    id: 'dragonCovenant', name: "Dragon's Covenant", tier: 'legendary', icon: 'dragon',
    desc: 'At 6s, an ancient dragon answers this hero\'s call and sweeps over the enemy lines breathing fire: 380 magic damage to every enemy and a 5% max Health Burn per second for 5s.',
    apply: (b, u) => legendaryAt(u, 180, (b, s) => {
      const foes = foesOf(b, s).sort((a, c) => a.x - c.x || a.uid - c.uid);
      b.legendary(s, 'dragonCovenant', 0, 0, { side: s.team });
      foes.forEach((e, i) => b.schedule(54 + i * 4, () => { if (e.alive) { b.damage(s, e, 380 * L(s), 'magic', { tag: 'dragonfire' }); b.status(e, 'burn', 5, e.maxHp * 0.05, s.uid); } }));
    }),
  },
  {
    id: 'blackSun', name: 'Eclipse of the Black Sun', tier: 'legendary', icon: 'eclipse',
    desc: 'At 8s, the sun goes dark. A black sun swallows the light above the enemy team, dragging every enemy toward it for 2s, then collapses: 480 magic damage, 3s Silence and -40 Armor and Magic Resist for 8s.',
    apply: (b, u) => legendaryAt(u, 240, (b, s) => {
      const foes = foesOf(b, s);
      let cx = 0, cz = 0;
      for (const e of foes) { cx += e.x; cz += e.z; }
      cx /= foes.length; cz /= foes.length;
      let best = foes[0], bd = 1e9;
      for (const e of foes) { const d = Math.hypot(e.x - cx, e.z - cz); if (d < bd) { bd = d; best = e; } }
      const at: P = { x: best.x, z: best.z };
      b.legendary(s, 'blackSun', at.x, at.z);
      for (let i = 0; i < 4; i++) b.schedule(30 + i * 15, () => { for (const e of foesOf(b, s)) pullToward(b, e, at, 0.35, 1.1, 1.1); });
      b.schedule(100, () => {
        for (const e of foesOf(b, s)) {
          b.damage(s, e, 480 * L(s), 'magic', { tag: 'eclipse' });
          b.status(e, 'silence', 3, 0, s.uid);
          b.buff(e, { stat: 'armor', add: -40, dur: 8, key: 'eclipseA' });
          b.buff(e, { stat: 'mr', add: -40, dur: 8, key: 'eclipseM' });
        }
      });
    }),
  },
  {
    id: 'heavensVerdict', name: "Heaven's Verdict", tier: 'legendary', icon: 'sword',
    desc: 'When this hero first falls below 60% Health (or at 10s), the sky splits and a colossal sword of light falls on the enemy formation: 340 true damage within 3 hexes and a 1.2s stun, then hallowed ground heals allies 2% of max Health every half second for 5s.',
    apply: (b, u) => legendaryAt(u, 300, (b, s) => {
      const c = b.bestCluster(s, 3);
      b.legendary(s, 'heavensVerdict', c.x, c.z);
      b.schedule(36, () => {
        for (const e of b.enemiesNear(s, c, 3)) { b.damage(s, e, 340 * L(s), 'true', { tag: 'verdict' }); b.status(e, 'stun', 1.2, 0, s.uid); }
        for (let i = 0; i < 10; i++) b.schedule(15 * i + 1, () => { for (const a of b.alliesNear(s, c, 3.3)) b.heal(a, a.maxHp * 0.02, s); });
      });
    }, (b, s) => s.hp < s.maxHp * 0.6),
  },
  {
    id: 'starfall', name: 'Requiem of Falling Stars', tier: 'legendary', icon: 'star',
    desc: 'At 7s, this hero tears open the night: 14 stars rain on the enemy side over 3s, each dealing 135 magic damage within 1 hex and stunning for 0.4s.',
    apply: (b, u) => legendaryAt(u, 210, (b, s) => {
      b.legendary(s, 'starfall', 0, 0);
      for (let i = 0; i < 14; i++)
        b.schedule(40 + i * 6, () => {
          const foes = foesOf(b, s);
          if (!foes.length) return;
          const t = foes[b.rng.int(foes.length)];
          const x = t.x, z = t.z;
          b.fx('starfallStar', { u: s, x, z, data: { i } });
          b.schedule(9, () => { for (const e of b.enemiesNear(s, { x, z }, 1)) { b.damage(s, e, 135 * L(s), 'magic', { tag: 'starfall' }); b.status(e, 'stun', 0.4, 0, s.uid); } });
        });
    }),
  },
  {
    id: 'phoenix', name: 'Phoenix Ascendant', tier: 'legendary', icon: 'phoenix',
    desc: 'When this hero dies, it is reborn in phoenix fire at full Health with wings of flame: +50% Attack Speed, 360 magic damage to enemies within 2 hexes, and it scorches them for 2% of their max Health every half second.',
    apply: (b, u) => {
      let used = false, reborn = false;
      u.beforeDeath.push((b, s) => {
        if (used) return false;
        used = true;
        s.hp = 1;
        b.legendary(s, 'phoenix', s.x, s.z);
        b.status(s, 'untargetable', 2.2, 0, s.uid);
        b.hold(s, 2.2, s.uid);
        b.schedule(60, () => {
          if (!s.alive) return;
          b.heal(s, s.maxHp, s);
          reborn = true;
          s.mem.phoenix = 1; // the view syncs the rebirth on this flag
          b.buff(s, { stat: 'as', mul: 1.5, dur: -1, key: 'L_ph' });
          for (const e of b.enemiesNear(s, s, 2)) b.damage(s, e, 360 * L(s), 'magic', { tag: 'rebirth' });
        });
        return true;
      });
      u.onTick.push((b, s) => {
        if (!reborn || b.tick % 15) return;
        for (const e of b.enemiesNear(s, s, 2)) b.damage(s, e, e.maxHp * 0.02 * Math.min(2, L(s)), 'magic', { tag: 'phoenixAura', noVamp: true });
      });
    },
  },
  {
    id: 'leviathan', name: "Leviathan's Wake", tier: 'legendary', icon: 'wave',
    desc: 'At 8s, the sea rises over the arena: a tidal wave crashes across the enemy side for 400 magic damage, knocking enemies back and stunning them for 0.8s, then a Leviathan erupts beneath the strongest enemy for 30% of its max Health as true damage.',
    apply: (b, u) => legendaryAt(u, 240, (b, s) => {
      const foes = foesOf(b, s);
      const big = foes.slice().sort((a, c) => c.maxHp - a.maxHp || a.uid - c.uid)[0];
      b.legendary(s, 'leviathan', big.x, big.z, { side: s.team, target: big.uid });
      const dir = s.team === 0 ? -1 : 1;
      b.schedule(45, () => {
        for (const e of foesOf(b, s)) {
          b.damage(s, e, 400 * L(s), 'magic', { tag: 'wave' });
          if (!e.alive) continue;
          pushAlong(b, e, 0, dir, 1.1, 0.4);
          b.status(e, 'stun', 0.8, 0, s.uid);
        }
      });
      b.schedule(95, () => { if (big.alive) { b.damage(s, big, big.maxHp * 0.3 * Math.min(2, L(s)), 'true', { tag: 'leviathan' }); b.status(big, 'knockup', 1.5, 0, s.uid); } });
    }),
  },
];

/** late-bound kits for Mirror Rite (avoids an import cycle) */
export const KITS_LATE: { k?: Record<string, import('../sim/battle').Kit> } = {};

export const AUGS: Record<string, AugDef> = Object.fromEntries(list.map((a) => [a.id, a]));
export const AUG_LIST = list;
export const byTier = (t: AugTier) => list.filter((a) => a.tier === t);
