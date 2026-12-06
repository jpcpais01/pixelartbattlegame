/** Class bonuses applied at battle start (cumulative tiers, counting every unit). */
import type { Battle, Unit, Team } from './battle';
import { HEROES } from '../data/heroes';
import { CLASS_IDS, tierFor, type ClassId } from '../data/classes';
import { hexDist } from './hex';
import { KITS } from './kits';

export function classCounts(heroes: { hero: string }[]): Record<ClassId, number> {
  const c = Object.fromEntries(CLASS_IDS.map((k) => [k, 0])) as Record<ClassId, number>;
  for (const h of heroes) for (const k of HEROES[h.hero as keyof typeof HEROES].classes) c[k]++;
  return c;
}

const has = (u: Unit, c: ClassId) => u.def.classes.includes(c);

export function applyTraits(b: Battle) {
  for (const team of [0, 1] as Team[]) {
    const units = b.units.filter((u) => u.team === team);
    const counts = classCounts(units);
    const tier = (c: ClassId) => tierFor(counts[c]);
    b.flags[`tiers${team}`] = 0;
    // ---- Ironclad
    const ic = tier('ironclad');
    for (const u of units) {
      if (!has(u, 'ironclad')) {
        if (ic >= 2) {
          b.buff(u, { stat: 'armor', add: 25, dur: -1, key: 'ic5a' });
          b.buff(u, { stat: 'mr', add: 25, dur: -1, key: 'ic5m' });
        }
        continue;
      }
      if (ic >= 0) b.buff(u, { stat: 'hp', mul: 1.12, dur: -1, key: 'ic1' });
      if (ic >= 1) b.schedule(1, () => b.shieldUnit(u, u.maxHp * 0.2, 60, u, 'ic3'));
      if (ic >= 2) {
        b.buff(u, { stat: 'armor', add: 50, dur: -1, key: 'ic5a' });
        b.buff(u, { stat: 'mr', add: 50, dur: -1, key: 'ic5m' });
      }
      if (ic >= 3) {
        u.ccImmune++;
        u.reflect += 0.25;
      }
    }
    // ---- Blademaster
    const bm = tier('blademaster');
    for (const u of units) {
      if (!has(u, 'blademaster')) continue;
      if (bm >= 0) b.buff(u, { stat: 'as', mul: 1.12, dur: -1, key: 'bm1' });
      if (bm >= 1)
        u.onAttackHit.push((b, self, t) => {
          if (t.alive && b.rng.chance(0.25)) {
            b.damage(self, t, self.stat('ad'), 'phys', { attack: true, tag: 'double' });
            b.fx('doubleStrike', { u: self, target: t });
          }
        });
      if (bm >= 2) {
        b.buff(u, { stat: 'crit', add: 0.3, dur: -1, key: 'bm5c' });
        b.buff(u, { stat: 'critDmg', add: 0.3, dur: -1, key: 'bm5d' });
      }
      if (bm >= 3)
        u.onAttackHit.push((b, self, t) => {
          if (self.attacks % 3 !== 0) return;
          const dx = t.x - self.x, dz = t.z - self.z;
          const l = Math.hypot(dx, dz) || 1;
          const fx = dx / l, fz = dz / l;
          b.fx('bladeWave', { u: self, x: self.x, z: self.z, data: { fx, fz } });
          for (const e of b.enemies(self)) {
            const ex = e.x - self.x, ez = e.z - self.z;
            const along = ex * fx + ez * fz;
            const across = Math.abs(ex * fz - ez * fx);
            if (along > 0 && along < 4.5 && across < 0.7) b.damage(self, e, self.stat('ad') * 1.2, 'phys', { tag: 'wave' });
          }
        });
    }
    // ---- Arcanist
    const ar = tier('arcanist');
    for (const u of units) {
      const isA = has(u, 'arcanist');
      if (ar >= 1) b.buff(u, { stat: 'ap', add: isA ? 45 : 20, dur: -1, key: 'ar3' });
      if (!isA) continue;
      if (ar === 0) b.buff(u, { stat: 'ap', add: 20, dur: -1, key: 'ar1' });
      if (ar >= 2) u.onTick.push((b, self) => { if (!self.action || self.action.slot !== 'cast') self.mana = Math.min(self.stat('mana'), self.mana + 3 / 30); });
      if (ar >= 3)
        u.onCast.push((b, self) => {
          if (self.mem.echoing) return;
          b.schedule(12, () => {
            if (!self.alive || !b.enemies(self).length) return;
            self.mem.echoing = 1;
            self.mem.power = 0.4;
            b.fx('echo', { u: self });
            const kit = KITS[self.hero];
            if (kit && self.action?.slot === 'cast') kit.cast(b, self, self.action);
            else if (kit) {
              // the original cast already ended: re-pick its target the way the ability would
              const target = kit.castTarget ? kit.castTarget(b, self) : self.target;
              const t = b.byId.get(target);
              kit.cast(b, self, { slot: 'cast', start: b.tick, impact: b.tick, end: b.tick, target, fired: true, tx: t?.x ?? self.x, tz: t?.z ?? self.z, variant: 0, locked: false });
            }
            self.mem.power = 1;
            self.mem.echoing = 0;
          });
        });
    }
    // ---- Hunter
    const hu = tier('hunter');
    for (const u of units) {
      if (!has(u, 'hunter')) continue;
      if (hu >= 0) b.buff(u, { stat: 'amp', mul: 1.1, dur: -1, key: 'hu1' });
      if (hu >= 1) {
        b.buff(u, { stat: 'range', add: 1, dur: -1, key: 'hu3r' });
        b.buff(u, { stat: 'as', mul: 1.2, dur: -1, key: 'hu3a' });
      }
      if (hu >= 2) u.onAttackHit.push((b, self, t) => { if (t.alive) b.status(t, 'mark', 3, 0.2, self.uid); });
      if (hu >= 3)
        u.onAttackHit.push((b, self, t) => {
          const near = b.enemies(self).filter((e) => e !== t && hexDist(e.col, e.row, t.col, t.row) <= 2).slice(0, 2);
          for (const e of near) b.projectile(self, e, 'split', 12, (b, tt) => { if (tt) b.damage(self, tt, self.stat('ad') * 0.5, 'phys', { tag: 'split' }); }, { y: 1 });
        });
    }
    // ---- Oracle
    const or = tier('oracle');
    const oracles = units.filter((u) => has(u, 'oracle'));
    for (const u of oracles) {
      if (or >= 0) u.onTick.push((b, self) => { if (b.tick % 15 === 0 && self.hp < self.maxHp) b.heal(self, self.maxHp * 0.01, self); });
      if (or >= 2) {
        u.mem.orShield = 120;
        u.onTick.push((b, self) => {
          if (b.tick < self.mem.orShield) return;
          self.mem.orShield = b.tick + 120;
          for (const a of b.alliesNear(self, self.col, self.row, 1)) if (a !== self) b.shieldUnit(a, 150, 4, self, 'or5');
          b.fx('oracleWard', { u: self });
        });
      }
    }
    if (or >= 2) for (const u of units) b.buff(u, { stat: 'healAmp', mul: 1.25, dur: -1, key: 'or5h' });
    if (or >= 1 && oracles.length) {
      // team-wide pulse every 5s, cast by the first Oracle still standing (keeps going if one dies)
      const key = `orHeal${team}`;
      b.flags[key] = 150;
      for (const o of oracles)
        o.onTick.push((b, self) => {
          if (b.tick < b.flags[key] || oracles.find((x) => x.alive) !== self) return;
          b.flags[key] = b.tick + 150;
          const a = b.lowestAlly(self);
          if (a && a.hp < a.maxHp) {
            b.heal(a, a.maxHp * 0.15, self);
            b.fx('oracleHeal', { u: self, target: a });
          }
        });
    }
    if (or >= 3) {
      const key = `fate${team}`;
      for (const u of units)
        u.beforeDeath.push((b, self) => {
          if (b.flags[key]) return false;
          b.flags[key] = 1;
          self.hp = self.maxHp * 0.5;
          b.status(self, 'untargetable', 1.5, 0, self.uid);
          b.fx('fatesGrace', { u: self });
          return true;
        });
    }
  }
}
