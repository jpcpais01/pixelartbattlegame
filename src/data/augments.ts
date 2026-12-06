/**
 * Augments: picked at the end of every round (1 of 3, each card rerollable
 * once) and applied to ONE hero. Bronze = stats, Silver = stats + small
 * triggers, Gold = strong triggers, Prismatic = rule-bending, Legendary =
 * a unique ultimate with a live in-battle cinematic.
 */
import type { Battle, Unit } from '../sim/battle';
import { hd, reachOf, HEX_W, type P } from '../sim/hex';
import { pullToward, pushAlong } from '../sim/kits/util';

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
const DOTS = new Set(['burn', 'bleed', 'poison']);

const list: AugDef[] = [
  // ------------------------------------------------------------ BRONZE
  { id: 'ironSkin', name: 'Iron Skin', tier: 'bronze', icon: 'shield', desc: '+30 Armor.', apply: (b, u) => perm(b, u, 'armor', { add: 30 }, 'a_ironSkin') },
  { id: 'spellward', name: 'Spellward', tier: 'bronze', icon: 'ward', desc: '+30 Magic Resist.', apply: (b, u) => perm(b, u, 'mr', { add: 30 }, 'a_spellward') },
  { id: 'vigor', name: 'Heart of Oak', tier: 'bronze', icon: 'heart', desc: '+160 max Health.', apply: (b, u) => perm(b, u, 'hp', { add: 160 }, 'a_vigor') },
  { id: 'whetstone', name: 'Whetstone', tier: 'bronze', icon: 'sword', desc: '+18% Attack Damage.', apply: (b, u) => perm(b, u, 'ad', { mul: 1.18 }, 'a_whet') },
  { id: 'quickdraw', name: 'Quickdraw', tier: 'bronze', icon: 'bolt', desc: '+18% Attack Speed.', apply: (b, u) => perm(b, u, 'as', { mul: 1.18 }, 'a_quick') },
  { id: 'focusCrystal', name: 'Focus Crystal', tier: 'bronze', icon: 'crystal', desc: '+20 Ability Power.', apply: (b, u) => perm(b, u, 'ap', { add: 20 }, 'a_focus') },
  { id: 'keenEye', name: 'Keen Eye', tier: 'bronze', icon: 'eye', desc: '+25% Crit Chance.', apply: (b, u) => perm(b, u, 'crit', { add: 0.25 }, 'a_keen') },
  { id: 'battery', name: 'Aether Battery', tier: 'bronze', icon: 'mana', desc: 'Starts combat with +25 Mana.', apply: (b, u) => { u.mana += 25; } },
  { id: 'brutal', name: 'Brutal Edge', tier: 'bronze', icon: 'skull', desc: '+30% Crit Damage.', apply: (b, u) => perm(b, u, 'critDmg', { add: 0.3 }, 'a_brutal') },
  { id: 'leech', name: 'Leech Fang', tier: 'bronze', icon: 'fang', desc: '+12% Omnivamp (heal for 12% of all damage dealt).', apply: (b, u) => perm(b, u, 'vamp', { add: 0.12 }, 'a_leech') },
  { id: 'banner', name: 'War Banner', tier: 'bronze', icon: 'banner', desc: '+10% damage dealt.', apply: (b, u) => perm(b, u, 'amp', { mul: 1.1 }, 'a_banner') },
  { id: 'boots', name: 'Windstride Boots', tier: 'bronze', icon: 'boot', desc: '+40% move speed and +8% Attack Speed.', apply: (b, u) => { perm(b, u, 'speed', { mul: 1.4 }, 'a_boots'); perm(b, u, 'as', { mul: 1.08 }, 'a_boots2'); } },

  { id: 'arcaneFont', name: 'Arcane Font', tier: 'bronze', icon: 'mana', desc: 'Abilities cost 10% less Mana.', apply: (b, u) => perm(b, u, 'mana', { mul: 0.9 }, 'a_font') },
  { id: 'wardingCharm', name: 'Warding Charm', tier: 'bronze', icon: 'ward', desc: 'Starts combat with a 320 shield for 8s.', apply: (b, u, k) => b.schedule(1, () => { b.shieldUnit(u, 320, 8, u, 'a_charm' + k); b.fx('oracleWard', { u }); }) },
  { id: 'trollBlood', name: 'Troll Blood', tier: 'bronze', icon: 'heart', desc: 'Regenerates 1.2% of max Health per second.', apply: (b, u) => u.onTick.push((b, s) => { if (b.tick % 15 === 0 && s.hp < s.maxHp) b.heal(s, s.maxHp * 0.006, s); }) },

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
  { id: 'emberRune', name: 'Cinder Rune', tier: 'silver', icon: 'flame', desc: 'Attacks Burn for 3% of max Health per second for 3s.', apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive) b.status(t, 'burn', 3, t.maxHp * 0.03, s.uid); }) },
  {
    id: 'arcaneSurge', name: 'Arcane Surge', tier: 'silver', icon: 'rune', desc: 'Each cast grants +30 Ability Power for the rest of combat (stacks).',
    apply: (b, u, k) => {
      let n = 0;
      u.onCast.push((b, s) => { n++; b.buff(s, { stat: 'ap', add: 30 * n, dur: -1, key: 'a_surge' + k }); });
    },
  },
  { id: 'longbow', name: 'Hawk Sight', tier: 'silver', icon: 'bow', desc: '+1 Range and +10% damage.', apply: (b, u) => { perm(b, u, 'range', { add: 1 }); perm(b, u, 'amp', { mul: 1.1 }); } },
  { id: 'giantSlayer', name: 'Giant Slayer', tier: 'silver', icon: 'axe', desc: 'Deals 25% more damage to enemies with more max Health than this hero.', apply: (b, u) => u.onDealt.push((b, s, t, amt) => { if (t.alive && t.maxHp > s.maxHp) b.damage(s, t, amt * 0.25, 'true', { tag: 'x:slay', noVamp: true }); }) },
  {
    id: 'warcry', name: 'War Cry', tier: 'silver', icon: 'banner', desc: 'At combat start, this hero and adjacent allies gain +15% Attack Speed and +15 Ability Power.',
    apply: (b, u, k) => { for (const a of b.alliesNear(u, u, 1)) { b.buff(a, { stat: 'as', mul: 1.15, dur: -1, key: 'a_cry' + u.uid + k }); b.buff(a, { stat: 'ap', add: 15, dur: -1, key: 'a_cry2' + u.uid + k }); } },
  },

  {
    id: 'venomCoat', name: 'Venom Coat', tier: 'silver', icon: 'fang', desc: 'Attacks poison the target for 28 damage per second for 3s (scales with star level).',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive) b.status(t, 'poison', 3, 28 * s.star, s.uid); }),
  },
  { id: 'sunder', name: 'Armor Breaker', tier: 'silver', icon: 'axe', desc: 'Attacks Sunder the target (-30 Armor) for 3s.', apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive) b.status(t, 'sunder', 3, 0, s.uid); }) },
  {
    id: 'spellshred', name: 'Spellshred', tier: 'silver', icon: 'rune', desc: 'Ability damage Shreds the target (-30 Magic Resist) for 4s.',
    apply: (b, u) => u.onDealt.push((b, s, t, _a, _d, tag) => { if (tag !== 'attack' && !DOTS.has(tag) && t.alive) b.status(t, 'shred', 4, 0, s.uid); }),
  },
  {
    id: 'rally', name: 'Rallying Cry', tier: 'silver', icon: 'banner', desc: 'When this hero uses its Special, allies within 3 hexes gain +30% Attack Speed and +20% damage for 4s.',
    apply: (b, u, k) => u.onSpecial.push((b, s) => {
      b.fx('rally', { u: s });
      for (const a of b.alliesNear(s, s, 3)) { b.buff(a, { stat: 'as', mul: 1.3, dur: 4, key: 'a_rallyS' + k }); b.buff(a, { stat: 'amp', mul: 1.2, dur: 4, key: 'a_rallyD' + k }); }
    }),
  },
  {
    id: 'lifeline', name: 'Lifeline', tier: 'silver', icon: 'heart', desc: 'Casting shields the most injured ally for 22% of its max Health for 4s.',
    apply: (b, u, k) => u.onCast.push((b, s) => { const a = b.lowestAlly(s) ?? s; b.shieldUnit(a, a.maxHp * 0.22, 4, s, 'a_life' + k); b.fx('oracleWard', { u: a }); }),
  },

  // ------------------------------------------------------------ GOLD
  {
    id: 'guardianAngel', name: 'Guardian Angel', tier: 'gold', icon: 'wings', desc: 'The first time this hero would die, it is instead held in a halo for 2s and returns with 25% Health.',
    apply: (b, u) => {
      let used = false;
      u.beforeDeath.push((b, s) => {
        if (used) return false;
        used = true;
        s.hp = 1;
        b.status(s, 'untargetable', 2, 0, s.uid);
        b.hold(s, 2, s.uid);
        b.fx('guardianAngel', { u: s, data: { dur: 2 } });
        b.schedule(60, () => { if (s.alive) b.heal(s, s.maxHp * 0.25, s); });
        return true;
      });
    },
  },
  {
    id: 'stormSpark', name: 'Storm Spark', tier: 'gold', icon: 'bolt', desc: 'Every 3rd attack calls lightning on the target for 190% AD magic damage, arcing to one more enemy.',
    apply: (b, u) => {
      let n = 0;
      u.onAttackHit.push((b, s, t) => {
        n++;
        if (n % 3 || !t.alive) return;
        b.fx('lightningStrike', { u: s, target: t });
        b.damage(s, t, s.stat('ad') * 1.9, 'magic', { tag: 'spark' });
        const m = b.enemies(s).filter((e) => e !== t).sort((a, c) => hd(a, t) - hd(c, t) || a.uid - c.uid)[0];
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
    id: 'echoBlade', name: 'Echoing Blade', tier: 'gold', icon: 'swords', desc: 'Attacks have a 55% chance to strike a second time.',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive && b.rng.chance(0.55)) { b.damage(s, t, s.stat('ad'), 'phys', { attack: true, tag: 'echo' }); b.fx('doubleStrike', { u: s, target: t }); } }),
  },
  { id: 'overflow', name: 'Mana Overflow', tier: 'gold', icon: 'mana', desc: 'After casting, refund 65% of max Mana.', apply: (b, u) => u.onCast.push((b, s) => { s.mana = Math.max(s.mana, s.stat('mana') * 0.65); }) },
  {
    id: 'titan', name: "Titan's Resolve", tier: 'gold', icon: 'crown', desc: 'Each hit taken or attack made grants +2 Armor, +2 Magic Resist and +2% damage (up to 12 stacks).',
    apply: (b, u, k) => {
      let n = 0;
      const add = (b: Battle, s: Unit) => {
        if (n >= 12) return;
        n++;
        b.buff(s, { stat: 'armor', add: 2 * n, dur: -1, key: 'a_titanA' + k });
        b.buff(s, { stat: 'mr', add: 2 * n, dur: -1, key: 'a_titanM' + k });
        b.buff(s, { stat: 'amp', mul: 1 + 0.02 * n, dur: -1, key: 'a_titanD' + k });
        if (n === 12) b.fx('titanMax', { u: s });
      };
      u.onDamaged.push((b, s) => add(b, s));
      u.onAttackHit.push((b, s) => add(b, s));
    },
  },
  { id: 'headstart', name: 'Burning Soul', tier: 'gold', icon: 'star', desc: 'The Special gauge starts at 30%.', apply: (b, u) => { u.special = Math.max(u.special, 30); } },
  {
    id: 'bloodlust', name: 'Bloodlust', tier: 'gold', icon: 'skull', desc: '+12% Attack Speed. Kills grant +60% Attack Speed for 5s and heal 25% of max Health.',
    apply: (b, u, k) => (perm(b, u, 'as', { mul: 1.12 }), u.onKill.push((b, s) => { b.buff(s, { stat: 'as', mul: 1.6, dur: 5, key: 'a_lust' + k }); b.heal(s, s.maxHp * 0.25, s); b.fx('bloodlust', { u: s }); })),
  },
  {
    id: 'quakeFists', name: 'Quaking Fists', tier: 'gold', icon: 'fist', desc: 'Casting knocks up adjacent enemies for 0.6s and deals 220 magic damage (scales with star level).',
    apply: (b, u) => u.onCast.push((b, s) => { b.fx('quake', { u: s, x: s.x, z: s.z }); for (const e of b.enemiesNear(s, s, 1)) { b.damage(s, e, 220 * s.star, 'magic'); b.status(e, 'knockup', 0.6, 0, s.uid); } }),
  },
  {
    id: 'aegis', name: 'Aegis Field', tier: 'gold', icon: 'ward', desc: 'Combat start: allies within 2 hexes gain a 210 shield (scales with star level) for 8s.',
    apply: (b, u, k) => b.schedule(2, () => { b.fx('aegis', { u, x: u.x, z: u.z }); for (const a of b.alliesNear(u, u, 2)) b.shieldUnit(a, 210 * u.star, 8, u, 'a_aegis' + u.uid + k); }),
  },

  {
    id: 'huntersMark', name: "Hunter's Mark", tier: 'gold', icon: 'eye', desc: 'Every 3rd attack Marks the target: it takes 20% more damage from every source for 4s.',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => { if (t.alive && s.attacks % 3 === 0) { b.status(t, 'mark', 4, 0.2, s.uid); b.fx('huntMark', { u: s, target: t }); } }),
  },
  {
    id: 'ironWill', name: 'Iron Will', tier: 'gold', icon: 'shield', desc: '+15% damage reduction. Immune to crowd control for the first 10s of combat.',
    apply: (b, u) => { perm(b, u, 'dr', { add: 0.15 }); u.ccImmune++; b.fx('ironWill', { u }); b.schedule(300, () => { u.ccImmune = Math.max(0, u.ccImmune - 1); }); },
  },
  {
    id: 'soulSiphon', name: 'Soul Siphon', tier: 'gold', icon: 'fang', desc: '35% of this hero\'s ability damage heals the most injured ally.',
    apply: (b, u) => u.onDealt.push((b, s, _t, amt, _d, tag) => { if (tag === 'attack' || DOTS.has(tag)) return; const a = b.lowestAlly(s); if (a && a.hp < a.maxHp) b.heal(a, amt * 0.35, s); }),
  },
  {
    id: 'lastStand', name: 'Last Stand', tier: 'gold', icon: 'skull', desc: 'The first time this hero drops below 35% Health, it gains +80% Attack Speed and 30% Omnivamp for the rest of combat.',
    apply: (b, u, k) => {
      let on = false;
      u.onDamaged.push((b, s) => {
        if (on || !s.alive || s.hp <= 0 || s.hp >= s.maxHp * 0.35) return;
        on = true;
        b.buff(s, { stat: 'as', mul: 1.8, dur: -1, key: 'a_lastS' + k });
        b.buff(s, { stat: 'vamp', add: 0.3, dur: -1, key: 'a_lastV' + k });
        b.fx('lastStand', { u: s });
      });
    },
  },
  {
    id: 'spellblade', name: 'Spellblade', tier: 'gold', icon: 'swords', desc: 'After casting, the next 3 attacks deal bonus magic damage equal to 60 (scales with star level) + 60% Ability Power.',
    apply: (b, u, k) => {
      const key = 'sb' + k;
      u.onCast.push((b, s) => { s.mem[key] = 3; b.fx('spellblade', { u: s }); });
      u.onAttackHit.push((b, s, t) => {
        if (!(s.mem[key] > 0) || !t.alive) return;
        s.mem[key]--;
        b.damage(s, t, 60 * s.star + s.stat('ap') * 0.6, 'magic', { tag: 'spellblade' });
        b.fx('spellbladeHit', { u: s, target: t });
      });
    },
  },

  // ------------------------------------------------------------ PRISMATIC
  {
    id: 'twinSpecial', name: 'Twin Souls', tier: 'prismatic', icon: 'twin', desc: 'This hero can use its Special twice per combat, and the gauge charges 80% faster.',
    apply: (b, u) => { u.specialMax = 2; u.onTick.push((b, s) => { if (s.specialUsed < s.specialMax) s.special = Math.min(100, s.special + (6.5 * 0.8) / 30); }); },
  },
  {
    id: 'spellEcho', name: 'Spell Echo', tier: 'prismatic', icon: 'rune', desc: 'Every ability is recast 0.4s later at 75% power.',
    apply: (b, u) => {
      let echoing = false;
      u.onCast.push((b, s) => {
        if (echoing) return;
        b.schedule(12, () => {
          const kit = KITS_LATE.k?.[s.hero];
          if (!s.alive || !kit || !b.enemies(s).length) return;
          echoing = true;
          const prev = s.mem.power ?? 1;
          s.mem.power = 0.75;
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
    id: 'ricochet', name: 'Ricochet', tier: 'prismatic', icon: 'split', desc: 'Attacks bounce to 2 more enemies for 90% damage.',
    apply: (b, u) => u.onAttackHit.push((b, s, t) => {
      let prev = t;
      const hit = [t];
      for (let i = 0; i < 2; i++) {
        const n = b.enemies(s).filter((e) => !hit.includes(e)).sort((a, c) => hd(a, prev) - hd(c, prev) || a.uid - c.uid)[0];
        if (!n) break;
        hit.push(n);
        const from = prev;
        b.schedule(3 + i * 3, () => { b.fx('bounce', { u: from, target: n }); if (n.alive) b.damage(s, n, s.stat('ad') * 0.9, 'phys', { tag: 'bounce' }); });
        prev = n;
      }
    }),
  },
  { id: 'colossus', name: 'Colossus', tier: 'prismatic', icon: 'crown', desc: 'Grows huge: +45% max Health, +20% damage, crowd control immune. -10% Attack Speed.', apply: (b, u) => { perm(b, u, 'hp', { mul: 1.45 }); perm(b, u, 'amp', { mul: 1.2 }); perm(b, u, 'as', { mul: 0.9 }); u.ccImmune++; u.mem.giant = 1; } },
  {
    id: 'undying', name: 'Undying Oath', tier: 'prismatic', icon: 'skull', desc: 'The first time this hero would die, it becomes unkillable for 3s, then heals 20% of max Health.',
    apply: (b, u) => {
      let state = 0; // 0 unused, 1 unkillable, 2 spent
      u.beforeDeath.push((b, s) => {
        if (state === 2) return false;
        if (state === 1) return true;
        state = 1;
        s.hp = 1;
        b.fx('undying', { u: s, data: { dur: 4 } });
        b.schedule(90, () => { state = 2; if (s.alive) b.heal(s, s.maxHp * 0.2, s); });
        return true;
      });
    },
  },
  {
    id: 'chainReaction', name: 'Chain Reaction', tier: 'prismatic', icon: 'burst', desc: 'Enemies this hero kills explode for 85% of their max Health as magic damage to enemies within 2 hexes.',
    apply: (b, u) => u.onKill.push((b, s, v) => { b.fx('corpseBlast', { u: s, x: v.x, z: v.z }); for (const e of b.enemiesNear(s, v, 2)) b.damage(s, e, v.maxHp * 0.85, 'magic', { tag: 'chain' }); }),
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

  {
    id: 'stormHeart', name: 'Storm Heart', tier: 'prismatic', icon: 'bolt', desc: 'Whenever this hero casts, 4 lightning bolts strike random enemies for 150 magic damage each (scales with star level).',
    apply: (b, u) => u.onCast.push((b, s) => {
      for (let i = 0; i < 4; i++) b.schedule(4 + i * 4, () => {
        const foes = b.enemies(s);
        if (!foes.length || !s.alive) return;
        const t = foes[b.rng.int(foes.length)];
        b.fx('lightningStrike', { u: s, target: t });
        b.damage(s, t, 150 * s.star * (s.stat('ap') / 100), 'magic', { tag: 'storm' });
      });
    }),
  },
  {
    id: 'divineShield', name: 'Divine Aegis', tier: 'prismatic', icon: 'wings', desc: 'Every 5s, gains a shield worth 25% of max Health for 3s and shrugs off stuns and freezes.',
    apply: (b, u, k) => {
      let next = 60;
      u.onTick.push((b, s) => {
        if (b.tick < next) return;
        next = b.tick + 150;
        b.shieldUnit(s, s.maxHp * 0.25, 3, s, 'a_divine' + k);
        for (const st of ['stun', 'freeze', 'root']) if (s.statuses.get(st)?.src !== s.uid) s.statuses.delete(st);
        b.fx('divineShield', { u: s });
      });
    },
  },
  {
    id: 'bloodMoon', name: 'Blood Moon', tier: 'prismatic', icon: 'eclipse', desc: 'All allies gain 10% Omnivamp. This hero gains 25% instead.',
    apply: (b, u, k) => b.schedule(1, () => {
      for (const a of b.allies(u)) if (a !== u) b.buff(a, { stat: 'vamp', add: 0.1, dur: -1, key: 'a_bloodMoon' });
      b.buff(u, { stat: 'vamp', add: 0.25, dur: -1, key: 'a_bloodMoonS' + k });
      b.fx('bloodMoon', { u });
    }),
  },

  // ------------------------------------------------------------ LEGENDARY (cinematic)
  // Timed legendaries wait for b.legendaryReady() so two cinematics never start on top of each other,
  // and a hero frozen by an enemy Chrono Fracture cannot call its legendary until time resumes.
  {
    id: 'heavensVerdict', name: "Heaven's Verdict", tier: 'legendary', icon: 'sword',
    desc: 'When this hero first falls below 60% Health (or after 10s), the sky splits and a colossal sword of light falls on the enemy formation: 340 true damage in 3 hexes, 1.2s stun, then hallowed ground heals allies 4% max Health per second for 5s.',
    apply: (b, u) => {
      let done = false, want = false;
      const go = (b: Battle, s: Unit) => {
        if (done || !s.alive || !b.legendaryReady() || s.has('timestop') || !b.enemies(s).length) return;
        done = true;
        const c = b.bestCluster(s, 3);
        const x = c.x, z = c.z;
        b.legendary(s, 'heavensVerdict', x, z);
        b.schedule(36, () => {
          for (const e of b.enemiesNear(s, c, 3)) { b.damage(s, e, 340 * L(s), 'true', { tag: 'verdict' }); b.status(e, 'stun', 1.2, 0, s.uid); }
          for (let i = 0; i < 10; i++) b.schedule(15 * i + 1, () => { for (const a of b.units.filter((o) => o.alive && o.team === s.team && b.wd(o, c) <= reachOf(3))) b.heal(a, a.maxHp * 0.02, s); });
        });
      };
      u.onDamaged.push((b, s) => { if (!want && s.hp < s.maxHp * 0.6) { want = true; go(b, s); } });
      u.onTick.push((b, s) => { if (want || b.tick >= 300) go(b, s); });
    },
  },
  {
    id: 'dragonCovenant', name: "Dragon's Covenant", tier: 'legendary', icon: 'dragon',
    desc: 'At 6s, an ancient dragon answers this hero\'s call and sweeps over the enemy lines breathing fire: 380 magic damage to every enemy and a 5% max Health burn per second for 5s.',
    apply: (b, u) => {
      let done = false;
      u.onTick.push((b, s) => {
        if (done || b.tick < 180 || !b.legendaryReady() || s.has('timestop')) return;
        const foes = b.units.filter((o) => o.alive && o.team !== s.team).sort((a, c) => a.x - c.x || a.uid - c.uid);
        if (!foes.length) return;
        done = true;
        b.legendary(s, 'dragonCovenant', 0, 0, { side: s.team });
        foes.forEach((e, i) => b.schedule(54 + i * 4, () => { if (e.alive) { b.damage(s, e, 380 * L(s), 'magic', { tag: 'dragonfire' }); b.status(e, 'burn', 5, e.maxHp * 0.05, s.uid); } }));
      });
    },
  },
  {
    id: 'blackSun', name: 'Eclipse of the Black Sun', tier: 'legendary', icon: 'eclipse',
    desc: 'At 8s, the sun goes dark. A black sun swallows the light above the enemy team, dragging every enemy toward it for 2s, then collapses: 520 magic damage, 3s silence and -40 Armor and Magic Resist for 8s.',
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
        const at = { x: best.x, z: best.z };
        b.legendary(s, 'blackSun', at.x, at.z);
        for (let i = 0; i < 4; i++) b.schedule(30 + i * 15, () => { for (const e of b.units.filter((o) => o.alive && o.team !== s.team)) pullLate(b, e, at); });
        b.schedule(100, () => {
          for (const e of b.units.filter((o) => o.alive && o.team !== s.team)) {
            b.damage(s, e, 520 * L(s), 'magic', { tag: 'eclipse' });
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
    desc: 'After this hero lands its first kill (or at 10s), time shatters: it blinks between every enemy in a storm of 12 strikes, each dealing 135% AD + 140 physical damage that can crit.',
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
            b.damage(s, t, (s.stat('ad') * 1.35 + 140) * (s.star === 3 ? 1.8 : s.star === 2 ? 1.3 : 1), 'phys', { canCrit: true, tag: 'myriad' });
          });
      };
      u.onKill.push((b, s) => { want = true; go(b, s); });
      u.onTick.push((b, s) => { if (want || b.tick >= 300) go(b, s); });
    },
  },
  {
    id: 'starfall', name: 'Requiem of Falling Stars', tier: 'legendary', icon: 'star',
    desc: 'At 7s, this hero tears open the night: 14 stars rain on the enemy side over 3s, each dealing 145 magic damage in 1 hex and stunning for 0.4s.',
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
            const x = t.x, z = t.z;
            b.fx('starfallStar', { u: s, x, z, data: { i } });
            b.schedule(9, () => { for (const e of b.units.filter((o) => o.alive && o.team !== s.team && b.wd(o, { x, z }) <= reachOf(1))) { b.damage(s, e, 145 * L(s), 'magic', { tag: 'starfall' }); b.status(e, 'stun', 0.4, 0, s.uid); } });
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
          for (const e of b.enemiesNear(s, s, 2)) b.damage(s, e, 300 * L(s), 'magic', { tag: 'rebirth' });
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
    id: 'chrono', name: 'Chrono Fracture', tier: 'legendary', icon: 'clock',
    desc: 'At 5s, time stops for everyone but this hero for 3s. It attacks at triple speed while frozen enemies cannot act; all the damage it dealt lands again, a third stronger, as one shattering burst when time resumes.',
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
          for (const e of foes) b.damage(s, e, (store / Math.max(1, foes.length)) * 1.33 * Math.min(2, L(s)), 'true', { tag: 'chronoBurst', noVamp: true });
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
            pushAlong(b, e, 0, dir, HEX_W, 0.4);
            b.status(e, 'stun', 0.8, 0, s.uid);
          }
        });
        b.schedule(95, () => { if (big.alive) { b.damage(s, big, big.maxHp * 0.3 * Math.min(2, L(s)), 'true', { tag: 'leviathan' }); b.status(big, 'knockup', 1.5, 0, s.uid); } });
      });
    },
  },
  {
    id: 'worldTree', name: 'Bloom of the World Tree', tier: 'legendary', icon: 'wings',
    desc: 'At 6s, a colossal tree bursts from the earth beside this hero\'s team. Its roots bind every enemy for 1.5s and deal 180 magic damage; its blossoms heal allies 24% of max Health over 3s and grant +30 Armor and Magic Resist for 6s.',
    apply: (b, u) => {
      let done = false;
      u.onTick.push((b, s) => {
        if (done || b.tick < 180 || !b.legendaryReady() || s.has('timestop') || !b.enemies(s).length) return;
        done = true;
        const al = b.allies(s);
        let cx = 0, cz = 0;
        for (const a of al) { cx += a.x; cz += a.z; }
        cx /= al.length; cz /= al.length;
        b.legendary(s, 'worldTree', cx < 0 ? 2.7 : -2.7, Math.max(-3.8, Math.min(3.8, cz)), { side: s.team });
        b.schedule(42, () => {
          for (const e of b.units.filter((o) => o.alive && o.team !== s.team)) { b.damage(s, e, 180 * L(s), 'magic', { tag: 'roots' }); b.status(e, 'root', 1.5, 0, s.uid); }
        });
        for (let i = 0; i < 6; i++) b.schedule(48 + i * 15, () => {
          for (const a of b.units.filter((o) => o.alive && o.team === s.team)) {
            b.heal(a, a.maxHp * 0.04 * Math.min(1.6, L(s)), s);
            if (i === 0) { b.buff(a, { stat: 'armor', add: 30, dur: 6, key: 'L_treeA' }); b.buff(a, { stat: 'mr', add: 30, dur: 6, key: 'L_treeM' }); }
          }
        });
      });
    },
  },
  {
    id: 'stormKing', name: 'Wrath of the Storm King', tier: 'legendary', icon: 'bolt',
    desc: 'At 7s, the sky blackens into a thunderhead. 10 bolts hammer the enemy team for 210 magic damage each, then a colossal strike falls on the healthiest enemy for 20% of its max Health as true damage and stuns it for 1.5s.',
    apply: (b, u) => {
      let done = false;
      u.onTick.push((b, s) => {
        if (done || b.tick < 210 || !b.legendaryReady() || s.has('timestop') || !b.enemies(s).length) return;
        done = true;
        b.legendary(s, 'stormKing', 0, 0, { side: s.team });
        for (let i = 0; i < 10; i++) b.schedule(45 + i * 5, () => {
          const foes = b.units.filter((o) => o.alive && o.team !== s.team).sort((a, c) => a.uid - c.uid);
          if (!foes.length) return;
          const t = foes[(i * 3 + b.rng.int(2)) % foes.length];
          b.fx('stormBolt', { u: s, target: t, data: { i } });
          b.damage(s, t, 210 * L(s), 'magic', { tag: 'storm' });
        });
        b.schedule(105, () => {
          const big = b.units.filter((o) => o.alive && o.team !== s.team).sort((a, c) => c.hp - a.hp || a.uid - c.uid)[0];
          if (!big) return;
          b.fx('stormFinale', { u: s, target: big, x: big.x, z: big.z });
          b.damage(s, big, big.maxHp * 0.2 * Math.min(2, L(s)), 'true', { tag: 'stormKing' });
          b.status(big, 'stun', 1.5, 0, s.uid);
          for (const e of b.enemiesNear(s, big, 1)) if (e !== big) b.damage(s, e, 200 * L(s), 'magic', { tag: 'storm' });
        });
      });
    },
  },
  {
    id: 'abyssalRift', name: 'Abyssal Rift', tier: 'legendary', icon: 'eclipse',
    desc: 'When this hero first falls below 50% Health (or at 9s), a rift tears open in the enemy formation. It drags enemies in with 3 pulses of 180 magic damage, then swallows the healthiest enemy for 2.5s and spits it out for 450 true damage.',
    apply: (b, u) => {
      let done = false, want = false;
      const go = (b: Battle, s: Unit) => {
        if (done || !s.alive || !b.legendaryReady() || s.has('timestop')) return;
        const foes = b.units.filter((o) => o.alive && o.team !== s.team);
        if (!foes.length) return;
        done = true;
        const c = b.bestCluster(s, 2);
        const at = { x: c.x, z: c.z };
        const prey = foes.slice().sort((a, c2) => c2.hp - a.hp || a.uid - c2.uid)[0];
        b.legendary(s, 'abyssalRift', at.x, at.z, { prey: prey.uid });
        [30, 50, 70].forEach((tk) => b.schedule(tk, () => {
          for (const e of b.units.filter((o) => o.alive && o.team !== s.team && b.wd(o, at) <= reachOf(3.2))) { pullLate(b, e, at); b.damage(s, e, 180 * L(s), 'magic', { tag: 'rift' }); }
        }));
        b.schedule(85, () => {
          if (!prey.alive) return;
          const spot = b.freeSpotNear(at, prey.rad, prey);
          b.moveTo(prey, spot.x, spot.z, 'pull', 0.25);
          b.status(prey, 'untargetable', 2.5, 0, s.uid);
          b.hold(prey, 2.5, s.uid);
          prey.mem.swallowed = 1;
        });
        b.schedule(160, () => {
          prey.mem.swallowed = 0;
          if (!prey.alive) return;
          prey.statuses.delete('untargetable');
          b.damage(s, prey, 450 * L(s), 'true', { tag: 'riftSpit' });
          b.status(prey, 'knockup', 0.8, 0, s.uid);
        });
      };
      u.onDamaged.push((b, s) => { if (!want && s.hp < s.maxHp * 0.5) { want = true; go(b, s); } });
      u.onTick.push((b, s) => { if (want || b.tick >= 270) go(b, s); });
    },
  },
];

/** late-bound kits for Spell Echo (avoids an import cycle) */
export const KITS_LATE: { k?: Record<string, import('../sim/battle').Kit> } = {};

function pullLate(b: Battle, e: Unit, at: P) {
  pullToward(b, e, at, 0.35, 1.1, 1.1);
}

export const AUGS: Record<string, AugDef> = Object.fromEntries(list.map((a) => [a.id, a]));
export const AUG_LIST = list;
export const byTier = (t: AugTier) => list.filter((a) => a.tier === t);
