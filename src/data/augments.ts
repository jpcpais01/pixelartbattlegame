/**
 * Augments: picked at the end of every round (1 of 3, each card rerollable
 * once) and applied to ONE hero. Bronze = stats, Silver = stats + small
 * triggers, Gold = strong triggers, Prismatic = rule-bending, Legendary =
 * a unique ultimate with a live in-battle cinematic.
 */
import type { Battle, Unit } from '../sim/battle';
import { hexDist, hexX, hexZ, ROWS, COLS } from '../sim/hex';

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
const perm = (b: Battle, u: Unit, stat: Parameters<Battle['buff']>[1]['stat'], v: { add?: number; mul?: number }, _key?: string) => b.buff(u, { stat, ...v, dur: -1 });
/** legendary power scale by star */
const L = (u: Unit) => [1, 1.6, 2.6][u.star - 1];

const list: AugDef[] = [
  // ------------------------------------------------------------ BRONZE
  { id: 'ironSkin', name: 'Iron Skin', tier: 'bronze', icon: 'shield', desc: '+30 Armor.', apply: (b, u) => perm(b, u, 'armor', { add: 30 }, 'a_ironSkin') },
  { id: 'spellward', name: 'Spellward', tier: 'bronze', icon: 'ward', desc: '+30 Magic Resist.', apply: (b, u) => perm(b, u, 'mr', { add: 30 }, 'a_spellward') },
  { id: 'vigor', name: 'Heart of Oak', tier: 'bronze', icon: 'heart', desc: '+220 max Health.', apply: (b, u) => perm(b, u, 'hp', { add: 220 }, 'a_vigor') },
  { id: 'whetstone', name: 'Whetstone', tier: 'bronze', icon: 'sword', desc: '+18% Attack Damage.', apply: (b, u) => perm(b, u, 'ad', { mul: 1.18 }, 'a_whet') },
  { id: 'quickdraw', name: 'Quickdraw', tier: 'bronze', icon: 'bolt', desc: '+18% Attack Speed.', apply: (b, u) => perm(b, u, 'as', { mul: 1.18 }, 'a_quick') },
  { id: 'focusCrystal', name: 'Focus Crystal', tier: 'bronze', icon: 'crystal', desc: '+25 Ability Power.', apply: (b, u) => perm(b, u, 'ap', { add: 25 }, 'a_focus') },
  { id: 'keenEye', name: 'Keen Eye', tier: 'bronze', icon: 'eye', desc: '+18% Crit Chance.', apply: (b, u) => perm(b, u, 'crit', { add: 0.18 }, 'a_keen') },
  { id: 'battery', name: 'Aether Battery', tier: 'bronze', icon: 'mana', desc: 'Starts combat with +25 Mana.', apply: (b, u) => { u.mana += 25; } },
  { id: 'brutal', name: 'Brutal Edge', tier: 'bronze', icon: 'skull', desc: '+30% Crit Damage.', apply: (b, u) => perm(b, u, 'critDmg', { add: 0.3 }, 'a_brutal') },
  { id: 'leech', name: 'Leech Fang', tier: 'bronze', icon: 'fang', desc: '+12% Omnivamp (heal for 12% of all damage dealt).', apply: (b, u) => perm(b, u, 'vamp', { add: 0.12 }, 'a_leech') },
  { id: 'banner', name: 'War Banner', tier: 'bronze', icon: 'banner', desc: '+10% damage dealt.', apply: (b, u) => perm(b, u, 'amp', { mul: 1.1 }, 'a_banner') },
  { id: 'boots', name: 'Windstride Boots', tier: 'bronze', icon: 'boot', desc: '+40% move speed and +8% Attack Speed.', apply: (b, u) => { perm(b, u, 'speed', { mul: 1.4 }, 'a_boots'); perm(b, u, 'as', { mul: 1.08 }, 'a_boots2'); } },

  // ------------------------------------------------------------ SILVER
  {
    id: 'secondWind', name: 'Second Wind', tier: 'silver', icon: 'heart', desc: 'The first time this hero falls below 40% Health, heal 30% of max Health.',
    apply: (b, u) => {
      let used = false;
      u.onDamaged.push((b, s) => { if (!used && s.alive && s.hp > 0 && s.hp < s.maxHp * 0.4) { used = true; b.heal(s, s.maxHp * 0.3, s); b.fx('augHeal', { u: s }); } });
    },
  },
  { id: 'thorns', name: 'Briar Mail', tier: 'silver', icon: 'thorn', desc: '+20 Armor. Reflects 18% of damage taken.', apply: (b, u) => { perm(b, u, 'armor', { add: 20 }); u.reflect += 0.18; } },
  { id: 'manaSpring', name: 'Mana Spring', tier: 'silver', icon: 'mana', desc: 'Gains 2.5 Mana per second.', apply: (b, u) => u.onTick.push((b, s) => { if (!s.action || s.action.slot !== 'cast') s.mana = Math.min(s.stat('mana'), s.mana + 2.5 / 30); }) },
  { id: 'gambit', name: 'Opening Gambit', tier: 'silver', icon: 'bolt', desc: '+50% Attack Speed for the first 5 seconds of combat.', apply: (b, u, k) => b.buff(u, { stat: 'as', mul: 1.5, dur: 5, key: 'a_gambit' + k }) },
  {
    id: 'executioner', name: 'Executioner', tier: 'silver', icon: 'skull', desc: 'Deals 30% more damage to enemies below 40% Health.',
    apply: (b, u) => u.onDealt.push((b, s, t, amt) => { if (t.alive && t.hp < t.maxHp * 0.4) b.damage(s, t, amt * 0.3, 'true', { tag: 'x:exec', noVamp: true }); }),
  },
  { id: 'bulwarkCharm', name: 'Bulwark Charm', tier: 'silver', icon: 'shield', desc: 'Starts combat with a shield of 300 (scales with star level) for 10s.', apply: (b, u, k) => b.schedule(1, () => b.shieldUnit(u, 300 * u.star, 10, u, 'a_charm' + k)) },
  { id: 'frostRune', name: 'Rime Rune', tier: 'silver', icon: 'snow', desc: 'Attacks Chill (-25% Attack Speed) and deal +30 magic damage.', apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive) { b.status(t, 'chill', 2, 0, s.uid); b.damage(s, t, 30, 'magic', { tag: 'rune' }); } }) },
  { id: 'emberRune', name: 'Cinder Rune', tier: 'silver', icon: 'flame', desc: 'Attacks Burn for 2% of max Health per second for 3s.', apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive) b.status(t, 'burn', 3, t.maxHp * 0.02, s.uid); }) },
  {
    id: 'arcaneSurge', name: 'Arcane Surge', tier: 'silver', icon: 'rune', desc: 'Each cast grants +18 Ability Power for the rest of combat (stacks).',
    apply: (b, u, k) => {
      let n = 0;
      u.onCast.push((b, s) => { n++; b.buff(s, { stat: 'ap', add: 18 * n, dur: -1, key: 'a_surge' + k }); });
    },
  },
  { id: 'longbow', name: 'Hawk Sight', tier: 'silver', icon: 'bow', desc: '+1 Range and +10% damage.', apply: (b, u) => { perm(b, u, 'range', { add: 1 }); perm(b, u, 'amp', { mul: 1.1 }); } },
  { id: 'giantSlayer', name: 'Giant Slayer', tier: 'silver', icon: 'axe', desc: 'Deals 25% more damage to enemies with more max Health than this hero.', apply: (b, u) => u.onDealt.push((b, s, t, amt) => { if (t.alive && t.maxHp > s.maxHp) b.damage(s, t, amt * 0.25, 'true', { tag: 'x:slay', noVamp: true }); }) },
  {
    id: 'warcry', name: 'Rallying Cry', tier: 'silver', icon: 'banner', desc: 'At combat start, this hero and adjacent allies gain +15% Attack Speed and +15 Ability Power.',
    apply: (b, u, k) => { for (const a of b.alliesNear(u, u.col, u.row, 1)) { b.buff(a, { stat: 'as', mul: 1.15, dur: -1, key: 'a_cry' + u.uid + k }); b.buff(a, { stat: 'ap', add: 15, dur: -1, key: 'a_cry2' + u.uid + k }); } },
  },

  // ------------------------------------------------------------ GOLD
  {
    id: 'guardianAngel', name: 'Guardian Angel', tier: 'gold', icon: 'wings', desc: 'The first time this hero would die, it is instead held in a halo for 2s and returns with 50% Health.',
    apply: (b, u) => {
      let used = false;
      u.beforeDeath.push((b, s) => {
        if (used) return false;
        used = true;
        s.hp = 1;
        b.status(s, 'untargetable', 2, 0, s.uid);
        b.hold(s, 2, s.uid);
        b.fx('guardianAngel', { u: s, data: { dur: 2 } });
        b.schedule(60, () => { if (s.alive) b.heal(s, s.maxHp * 0.5, s); });
        return true;
      });
    },
  },
  {
    id: 'stormSpark', name: 'Storm Spark', tier: 'gold', icon: 'bolt', desc: 'Every 4th attack calls lightning on the target for 150% AD magic damage, arcing to one more enemy.',
    apply: (b, u) => {
      let n = 0;
      u.onAttackHit.push((b, s, t) => {
        n++;
        if (n % 4 || !t.alive) return;
        b.fx('lightningStrike', { u: s, target: t });
        b.damage(s, t, s.stat('ad') * 1.5, 'magic', { tag: 'spark' });
        const m = b.enemies(s).filter((e) => e !== t).sort((a, c) => hexDist(a.col, a.row, t.col, t.row) - hexDist(c.col, c.row, t.col, t.row) || a.uid - c.uid)[0];
        if (m) { b.fx('arc', { u: t, target: m }); b.damage(s, m, s.stat('ad') * 0.9, 'magic', { tag: 'spark' }); }
      });
    },
  },
  {
    id: 'vampPact', name: 'Crimson Pact', tier: 'gold', icon: 'fang', desc: '+25% Omnivamp. Overhealing becomes a shield (up to 40% max Health).',
    apply: (b, u) => {
      perm(b, u, 'vamp', { add: 0.25 });
      u.onHealed.push((b, s, _h, over) => {
        if (over <= 1) return;
        const cur = s.shields.find((x) => x.key === 'a_pact');
        const amt = Math.min(s.maxHp * 0.4, (cur?.amt ?? 0) + over);
        s.shields = s.shields.filter((x) => x.key !== 'a_pact');
        s.shields.push({ amt, until: b.tick + 180, key: 'a_pact' });
      });
    },
  },
  {
    id: 'echoBlade', name: 'Echoing Blade', tier: 'gold', icon: 'swords', desc: 'Attacks have a 40% chance to strike a second time.',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive && b.rng.chance(0.4)) { b.damage(s, t, s.stat('ad'), 'phys', { attack: true, tag: 'echo' }); b.fx('doubleStrike', { u: s, target: t }); } }),
  },
  { id: 'overflow', name: 'Mana Overflow', tier: 'gold', icon: 'mana', desc: 'After casting, refund 40% of max Mana.', apply: (b, u) => u.onCast.push((b, s) => { s.mana = Math.max(s.mana, s.stat('mana') * 0.4); }) },
  {
    id: 'titan', name: "Titan's Resolve", tier: 'gold', icon: 'crown', desc: 'Each hit taken or attack made grants +2 Armor, +2 Magic Resist and +2% damage (up to 25 stacks).',
    apply: (b, u, k) => {
      let n = 0;
      const add = (b: Battle, s: Unit) => {
        if (n >= 25) return;
        n++;
        b.buff(s, { stat: 'armor', add: 2 * n, dur: -1, key: 'a_titanA' + k });
        b.buff(s, { stat: 'mr', add: 2 * n, dur: -1, key: 'a_titanM' + k });
        b.buff(s, { stat: 'amp', mul: 1 + 0.02 * n, dur: -1, key: 'a_titanD' + k });
        if (n === 25) b.fx('titanMax', { u: s });
      };
      u.onDamaged.push((b, s) => add(b, s));
      u.onAttackHit.push((b, s) => add(b, s));
    },
  },
  { id: 'headstart', name: 'Burning Soul', tier: 'gold', icon: 'star', desc: 'The Special gauge starts at 60%.', apply: (b, u) => { u.special = Math.max(u.special, 60); } },
  {
    id: 'bloodlust', name: 'Bloodlust', tier: 'gold', icon: 'skull', desc: 'Kills grant +35% Attack Speed for 5s and heal 20% of max Health.',
    apply: (b, u, k) => u.onKill.push((b, s) => { b.buff(s, { stat: 'as', mul: 1.35, dur: 5, key: 'a_lust' + k }); b.heal(s, s.maxHp * 0.2, s); b.fx('bloodlust', { u: s }); }),
  },
  {
    id: 'quakeFists', name: 'Quaking Fists', tier: 'gold', icon: 'fist', desc: 'Casting knocks up adjacent enemies for 0.6s and deals 150 magic damage (scales with star level).',
    apply: (b, u) => u.onCast.push((b, s) => { b.fx('quake', { u: s, x: s.x, z: s.z }); for (const e of b.enemiesNear(s, s.col, s.row, 1)) { b.damage(s, e, 150 * s.star, 'magic'); b.status(e, 'knockup', 0.6, 0, s.uid); } }),
  },
  {
    id: 'aegis', name: 'Aegis Field', tier: 'gold', icon: 'ward', desc: 'Combat start: allies within 2 hexes gain a 300 shield (scales with star level) for 8s.',
    apply: (b, u, k) => b.schedule(2, () => { b.fx('aegis', { u, x: u.x, z: u.z }); for (const a of b.alliesNear(u, u.col, u.row, 2)) b.shieldUnit(a, 300 * u.star, 8, u, 'a_aegis' + u.uid + k); }),
  },

  // ------------------------------------------------------------ PRISMATIC
  {
    id: 'twinSpecial', name: 'Twin Souls', tier: 'prismatic', icon: 'twin', desc: 'This hero can use its Special twice per combat, and the gauge charges 40% faster.',
    apply: (b, u) => { u.specialMax = 2; u.onTick.push((b, s) => { if (s.specialUsed < s.specialMax) s.special = Math.min(100, s.special + (6.5 * 0.4) / 30); }); },
  },
  {
    id: 'spellEcho', name: 'Spell Echo', tier: 'prismatic', icon: 'rune', desc: 'Every ability is recast 0.4s later at 60% power.',
    apply: (b, u) => {
      let echoing = false;
      u.onCast.push((b, s) => {
        if (echoing) return;
        b.schedule(12, () => {
          const kit = KITS_LATE.k?.[s.hero];
          if (!s.alive || !kit || !b.enemies(s).length) return;
          echoing = true;
          const prev = s.mem.power ?? 1;
          s.mem.power = 0.6;
          b.fx('echo', { u: s });
          // re-pick the target the way the ability would (e.g. healers aim at allies, not at the attack target)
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
    id: 'ricochet', name: 'Ricochet', tier: 'prismatic', icon: 'split', desc: 'Attacks bounce to 2 more enemies for 60% damage.',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => {
      let prev = t;
      const hit = [t];
      for (let i = 0; i < 2; i++) {
        const n = b.enemies(s).filter((e) => !hit.includes(e)).sort((a, c) => hexDist(a.col, a.row, prev.col, prev.row) - hexDist(c.col, c.row, prev.col, prev.row) || a.uid - c.uid)[0];
        if (!n) break;
        hit.push(n);
        const from = prev;
        b.schedule(3 + i * 3, () => { b.fx('bounce', { u: from, target: n }); if (n.alive) b.damage(s, n, s.stat('ad') * 0.6, 'phys', { tag: 'bounce' }); });
        prev = n;
      }
    }),
  },
  { id: 'colossus', name: 'Colossus', tier: 'prismatic', icon: 'crown', desc: 'Grows huge: +60% max Health, +25% damage, crowd control immune. -10% Attack Speed.', apply: (b, u) => { perm(b, u, 'hp', { mul: 1.6 }); perm(b, u, 'amp', { mul: 1.25 }); perm(b, u, 'as', { mul: 0.9 }); u.ccImmune++; u.mem.giant = 1; } },
  {
    id: 'undying', name: 'Undying Oath', tier: 'prismatic', icon: 'skull', desc: 'The first time this hero would die, it becomes unkillable for 4s, then heals 40% of max Health.',
    apply: (b, u) => {
      let state = 0; // 0 unused, 1 unkillable, 2 spent
      u.beforeDeath.push((b, s) => {
        if (state === 2) return false;
        if (state === 1) return true;
        state = 1;
        s.hp = 1;
        b.fx('undying', { u: s, data: { dur: 4 } });
        b.schedule(120, () => { state = 2; if (s.alive) b.heal(s, s.maxHp * 0.4, s); });
        return true;
      });
    },
  },
  {
    id: 'chainReaction', name: 'Chain Reaction', tier: 'prismatic', icon: 'burst', desc: 'Enemies this hero kills explode for 35% of their max Health as magic damage to nearby enemies.',
    apply: (b, u) => u.onKill.push((b, s, v) => { b.fx('corpseBlast', { u: s, x: v.x, z: v.z }); for (const e of b.enemiesNear(s, v.col, v.row, 1)) b.damage(s, e, v.maxHp * 0.35, 'magic', { tag: 'chain' }); }),
  },
  { id: 'timeWarp', name: 'Haste Sigil', tier: 'prismatic', icon: 'clock', desc: '+50% Attack Speed and +40% move speed. Mana costs are 25% lower.', apply: (b, u) => { perm(b, u, 'as', { mul: 1.5 }); perm(b, u, 'speed', { mul: 1.4 }); perm(b, u, 'mana', { mul: 0.75 }); } },
  {
    id: 'prismLance', name: 'Prism Lance', tier: 'prismatic', icon: 'prism', desc: 'Casting also fires a prismatic beam through the target: 250 magic damage (scales with star level) to every enemy in the line.',
    apply: (b, u) => u.onCast.push((b, s) => {
      const t0 = b.byId.get(s.target);
      const t = t0 && t0.targetable && t0.team !== s.team ? t0 : b.nearestEnemy(s);
      if (!t) return;
      const dx = t.x - s.x, dz = t.z - s.z, l = Math.hypot(dx, dz) || 1;
      b.fx('prismBeam', { u: s, x: s.x, z: s.z, data: { fx: dx / l, fz: dz / l } });
      for (const e of b.enemies(s)) {
        const ex = e.x - s.x, ez = e.z - s.z;
        const along = (ex * dx + ez * dz) / l, across = Math.abs(ex * dz - ez * dx) / l;
        if (along > 0 && across < 0.7) b.damage(s, e, 250 * s.star * (s.stat('ap') / 100), 'magic', { tag: 'prism' });
      }
    }),
  },

  // ------------------------------------------------------------ LEGENDARY (cinematic)
  // Timed legendaries wait for b.legendaryReady() so two cinematics never start on top of each other,
  // and a hero frozen by an enemy Chrono Fracture cannot call its legendary until time resumes.
  {
    id: 'heavensVerdict', name: "Heaven's Verdict", tier: 'legendary', icon: 'sword',
    desc: 'When this hero first falls below 60% Health (or after 10s), the sky splits and a colossal sword of light falls on the enemy formation: 700 true damage in 3 hexes, 2s stun, then hallowed ground heals allies 4% max Health per second for 5s.',
    apply: (b, u) => {
      let done = false, want = false;
      const go = (b: Battle, s: Unit) => {
        if (done || !s.alive || !b.legendaryReady() || s.has('timestop') || !b.enemies(s).length) return;
        done = true;
        const c = b.bestCluster(s, 3);
        const x = hexX(c.col, c.row), z = hexZ(c.col, c.row);
        b.legendary(s, 'heavensVerdict', x, z);
        b.schedule(36, () => {
          for (const e of b.enemiesNear(s, c.col, c.row, 3)) { b.damage(s, e, 700 * L(s), 'true', { tag: 'verdict' }); b.status(e, 'stun', 2, 0, s.uid); }
          for (let i = 0; i < 10; i++) b.schedule(15 * i + 1, () => { for (const a of b.units.filter((o) => o.alive && o.team === s.team && hexDist(o.col, o.row, c.col, c.row) <= 3)) b.heal(a, a.maxHp * 0.02, s); });
        });
      };
      u.onDamaged.push((b, s) => { if (!want && s.hp < s.maxHp * 0.6) { want = true; go(b, s); } });
      u.onTick.push((b, s) => { if (want || b.tick >= 300) go(b, s); });
    },
  },
  {
    id: 'dragonCovenant', name: "Dragon's Covenant", tier: 'legendary', icon: 'dragon',
    desc: 'At 6s, an ancient dragon answers this hero\'s call and sweeps over the enemy lines breathing fire: 450 magic damage to every enemy and a 5% max Health burn per second for 5s.',
    apply: (b, u) => {
      let done = false;
      u.onTick.push((b, s) => {
        if (done || b.tick < 180 || !b.legendaryReady() || s.has('timestop')) return;
        const foes = b.units.filter((o) => o.alive && o.team !== s.team).sort((a, c) => a.x - c.x || a.uid - c.uid);
        if (!foes.length) return;
        done = true;
        b.legendary(s, 'dragonCovenant', 0, 0, { side: s.team });
        foes.forEach((e, i) => b.schedule(54 + i * 4, () => { if (e.alive) { b.damage(s, e, 450 * L(s), 'magic', { tag: 'dragonfire' }); b.status(e, 'burn', 5, e.maxHp * 0.05, s.uid); } }));
      });
    },
  },
  {
    id: 'blackSun', name: 'Eclipse of the Black Sun', tier: 'legendary', icon: 'eclipse',
    desc: 'At 8s, the sun goes dark. A black sun swallows the light above the enemy team, dragging every enemy toward it for 2s, then collapses: 600 magic damage, 3s silence and -40 Armor and Magic Resist for 8s.',
    apply: (b, u) => {
      let done = false;
      u.onTick.push((b, s) => {
        if (done || b.tick < 240 || !b.legendaryReady() || s.has('timestop')) return;
        const foes = b.units.filter((o) => o.alive && o.team !== s.team);
        if (!foes.length) return;
        done = true;
        let cx = 0, cz = 0;
        for (const e of foes) { cx += e.x; cz += e.z; }
        cx /= foes.length; cz /= foes.length;
        let best = foes[0], bd = 1e9;
        for (const e of foes) { const d = Math.hypot(e.x - cx, e.z - cz); if (d < bd) { bd = d; best = e; } }
        const col = best.col, row = best.row;
        b.legendary(s, 'blackSun', hexX(col, row), hexZ(col, row));
        for (let i = 0; i < 4; i++) b.schedule(30 + i * 15, () => { for (const e of b.units.filter((o) => o.alive && o.team !== s.team)) pullLate(b, e, col, row); });
        b.schedule(100, () => {
          for (const e of b.units.filter((o) => o.alive && o.team !== s.team)) {
            b.damage(s, e, 600 * L(s), 'magic', { tag: 'eclipse' });
            b.status(e, 'silence', 3, 0, s.uid);
            b.buff(e, { stat: 'armor', add: -40, dur: 8, key: 'eclipseA' });
            b.buff(e, { stat: 'mr', add: -40, dur: 8, key: 'eclipseM' });
          }
        });
      });
    },
  },
  {
    id: 'myriadEdge', name: 'Thousand Blade Tempest', tier: 'legendary', icon: 'swords',
    desc: 'After this hero lands its first kill (or at 10s), time shatters: it blinks between every enemy in a storm of 12 strikes, each dealing 120% AD + 120 physical damage that can crit.',
    apply: (b, u) => {
      let done = false, want = false;
      const go = (b: Battle, s: Unit) => {
        if (done || !s.alive || !b.legendaryReady() || s.has('timestop') || !b.enemies(s).length) return;
        done = true;
        b.legendary(s, 'myriadEdge', s.x, s.z, { n: 12 });
        b.status(s, 'untargetable', 3.2, 0, s.uid);
        for (let i = 0; i < 12; i++)
          b.schedule(30 + i * 5, () => {
            const foes = b.units.filter((o) => o.alive && o.team !== s.team);
            if (!foes.length || !s.alive) return;
            const t = foes[i % foes.length];
            b.fx('myriadStrike', { u: s, target: t, data: { i } });
            b.damage(s, t, (s.stat('ad') * 1.2 + 120) * (s.star === 3 ? 1.8 : s.star === 2 ? 1.3 : 1), 'phys', { canCrit: true, tag: 'myriad' });
          });
      };
      u.onKill.push((b, s) => { want = true; go(b, s); });
      u.onTick.push((b, s) => { if (want || b.tick >= 300) go(b, s); });
    },
  },
  {
    id: 'starfall', name: 'Requiem of Falling Stars', tier: 'legendary', icon: 'star',
    desc: 'At 7s, this hero tears open the night: 14 stars rain on the enemy side over 3s, each dealing 220 magic damage in 1 hex and stunning for 0.4s.',
    apply: (b, u) => {
      let done = false;
      u.onTick.push((b, s) => {
        if (done || b.tick < 210 || !b.legendaryReady() || s.has('timestop')) return;
        if (!b.units.some((o) => o.alive && o.team !== s.team)) return;
        done = true;
        b.legendary(s, 'starfall', 0, 0);
        for (let i = 0; i < 14; i++)
          b.schedule(40 + i * 6, () => {
            const foes = b.units.filter((o) => o.alive && o.team !== s.team);
            if (!foes.length) return;
            const t = foes[b.rng.int(foes.length)];
            const x = t.x, z = t.z, col = t.col, row = t.row;
            b.fx('starfallStar', { u: s, x, z, data: { i } });
            b.schedule(9, () => { for (const e of b.units.filter((o) => o.alive && o.team !== s.team && hexDist(o.col, o.row, col, row) <= 1)) { b.damage(s, e, 220 * L(s), 'magic', { tag: 'starfall' }); b.status(e, 'stun', 0.4, 0, s.uid); } });
          });
      });
    },
  },
  {
    id: 'phoenix', name: 'Phoenix Ascendant', tier: 'legendary', icon: 'phoenix',
    desc: 'When this hero dies, it is reborn in phoenix fire at full Health with wings of flame: +50% Attack Speed, and it scorches all enemies within 2 hexes for 4% of their max Health per second.',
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
          for (const e of b.enemiesNear(s, s.col, s.row, 2)) b.damage(s, e, 300 * L(s), 'magic', { tag: 'rebirth' });
        });
        return true;
      });
      u.onTick.push((b, s) => {
        if (!reborn || b.tick % 15) return;
        for (const e of b.enemiesNear(s, s.col, s.row, 2)) b.damage(s, e, e.maxHp * 0.02 * Math.min(2, L(s)), 'magic', { tag: 'phoenixAura', noVamp: true });
      });
    },
  },
  {
    id: 'chrono', name: 'Chrono Fracture', tier: 'legendary', icon: 'clock',
    desc: 'At 5s, time stops for everyone but this hero for 3s. It attacks at triple speed while frozen enemies cannot act; all the damage it dealt lands again as one shattering burst when time resumes.',
    apply: (b, u) => {
      let done = false, active = false, store = 0;
      u.onDealt.push((b, me, t, amt, dt, tag) => { if (active && tag !== 'chronoBurst') { store += amt; me.mem.chronoStore = store; } });
      u.onTick.push((b, s) => {
        if (done || b.tick < 150 || !b.legendaryReady() || s.has('timestop') || !b.enemies(s).length) return;
        done = true;
        b.legendary(s, 'chrono', s.x, s.z);
        store = 0;
        s.mem.chronoStore = 0;
        active = true;
        s.mem.chrono = 1;
        for (const o of b.units) if (o !== s && o.alive) { o.statuses.set('timestop', { kind: 'timestop', until: b.tick + 30 + 90, value: 0, src: s.uid }); o.statuses.set('stun', { kind: 'stun', until: b.tick + 30 + 90, value: 0, src: s.uid }); if (o.action && !o.action.locked) o.action = null; }
        b.schedule(30, () => b.buff(s, { stat: 'as', mul: 3, dur: 3, key: 'L_chrono' }));
        b.schedule(120, () => {
          active = false;
          s.mem.chrono = 0;
          b.fx('chronoShatter', { u: s });
          const foes = b.units.filter((o) => o.alive && o.team !== s.team);
          for (const e of foes) b.damage(s, e, (store / Math.max(1, foes.length)) * Math.min(2, L(s)), 'true', { tag: 'chronoBurst', noVamp: true });
        });
      });
    },
  },
  {
    id: 'leviathan', name: "Leviathan's Wake", tier: 'legendary', icon: 'wave',
    desc: 'At 8s, the sea rises over the arena: a tidal wave crashes across the enemy side for 400 magic damage and knocks enemies back, then a Leviathan erupts beneath the strongest enemy, dealing 30% of its max Health as true damage.',
    apply: (b, u) => {
      let done = false;
      u.onTick.push((b, s) => {
        if (done || b.tick < 240 || !b.legendaryReady() || s.has('timestop')) return;
        const foes = b.units.filter((o) => o.alive && o.team !== s.team);
        if (!foes.length) return;
        done = true;
        const big = foes.slice().sort((a, c) => c.maxHp - a.maxHp || a.uid - c.uid)[0];
        b.legendary(s, 'leviathan', big.x, big.z, { side: s.team, target: big.uid });
        // knocked back = one hex straight away from this hero's side (flat-top hexes: same column, next row)
        const dir = s.team === 0 ? -1 : 1;
        b.schedule(45, () => {
          for (const e of b.units.filter((o) => o.alive && o.team !== s.team)) {
            b.damage(s, e, 400 * L(s), 'magic', { tag: 'wave' });
            if (!e.alive) continue;
            const nr = e.row + dir;
            if (nr >= 0 && nr < ROWS && b.cellFree(e.col, nr) && e.ccImmune <= 0) b.placeAt(e, e.col, nr, 'pull', 0.4);
            b.status(e, 'stun', 0.8, 0, s.uid);
          }
        });
        b.schedule(95, () => { if (big.alive) { b.damage(s, big, big.maxHp * 0.3 * Math.min(2, L(s)), 'true', { tag: 'leviathan' }); b.status(big, 'knockup', 1.5, 0, s.uid); } });
      });
    },
  },
];

/** late-bound kits for Spell Echo (avoids an import cycle) */
export const KITS_LATE: { k?: Record<string, import('../sim/battle').Kit> } = {};

function pullLate(b: Battle, e: Unit, col: number, row: number) {
  if (e.ccImmune > 0) return;
  const d0 = hexDist(e.col, e.row, col, row);
  if (d0 <= 1) return;
  let best: { col: number; row: number } | null = null, bd = d0;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (hexDist(c, r, e.col, e.row) !== 1 || !b.cellFree(c, r)) continue;
    const d = hexDist(c, r, col, row);
    if (d < bd) { bd = d; best = { col: c, row: r }; }
  }
  if (best) b.placeAt(e, best.col, best.row, 'pull', 0.35);
}

export const AUGS: Record<string, AugDef> = Object.fromEntries(list.map((a) => [a.id, a]));
export const AUG_LIST = list;
export const byTier = (t: AugTier) => list.filter((a) => a.tier === t);
