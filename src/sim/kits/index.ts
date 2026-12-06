/**
 * Hero kits: passive, basic attack, ability (mana) and special (gauge, once
 * per battle). Visual choreography is driven by the fx names emitted here
 * (src/view/fx/heroes/<id>.ts). No trig in the sim: directions come from
 * vectors, square roots and the DIR16 literals.
 */
import type { Battle, Kit, Unit } from '../battle';
import type { HeroId } from '../../data/heroes';
import { ap, mag, spotBeside, enemiesOnSegment, pushAlong, repeat } from './util';
import { clampArena, type P } from '../hex';

const SEC = 30;

/** unit vector from a to b (falls back to the unit's facing) */
function dirTo(u: Unit, x: number, z: number): [number, number] {
  const dx = x - u.x, dz = z - u.z, l = Math.sqrt(dx * dx + dz * dz);
  return l > 1e-4 ? [dx / l, dz / l] : [u.fx, u.fz];
}

/** a hit that is caught: the damage is handed back (called from onDamaged, before the death check) */
function undo(self: Unit, amt: number) {
  self.hp = Math.min(self.maxHp, self.hp + amt);
}

/** remove crowd control and damage over time */
function cleanse(u: Unit) {
  for (const k of ['stun', 'freeze', 'knockup', 'root', 'taunt', 'silence', 'slow', 'chill', 'burn', 'poison', 'bleed', 'mark', 'grievous']) u.statuses.delete(k);
}

// ---------------------------------------------------------------- Halvard (knight, Ironclad / Blademaster)
const halvard: Kit = {
  init(b, u) {
    u.onDamaged.push((b, self, src, amt) => {
      if (!src || src === self || src.team === self.team || !self.alive) return;
      self.mem.oath = (self.mem.oath ?? 0) + 1;
      if (self.mem.oath % 4) return;
      undo(self, amt);
      b.fx('oathParry', { u: self, target: src });
      if (src.alive && b.wd(self, src) <= self.rad + src.rad + 0.7) {
        const d = self.stat('ad') * 0.6 + self.v([30, 45, 70]);
        b.schedule(4, () => { if (self.alive && src.alive) b.damage(self, src, d, 'phys', { tag: 'riposte' }); });
      }
    });
  },
  attackVariant: (b, u) => ((u.attacks + 1) % 3 === 0 ? 1 : 0),
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.attacks % 3 === 0) {
      b.status(t, 'stun', 0.5, 0, u.uid);
      b.fx('shieldBash', { u, target: t });
    }
  },
  cast(b, u) {
    const dmg = mag(u, [120, 180, 290]);
    b.fx('aegisSlam', { u, x: u.x, z: u.z, data: { r: 1.5 } });
    for (const e of b.enemiesNear(u, u, 1.5)) {
      b.damage(u, e, dmg, 'magic');
      b.status(e, 'taunt', 1.5, 0, u.uid);
    }
    b.shieldUnit(u, mag(u, [200, 280, 420]), 4, u, 'aegis');
  },
  special(b, u) {
    b.fx('oathOfTheWall', { u, x: u.x, z: u.z, data: { r: 2.5, dur: 4 } });
    const sh = u.maxHp * 0.15;
    for (const a of b.alliesNear(u, u, 2.5)) {
      b.shieldUnit(a, sh, 4, u, 'oathwall');
      b.buff(a, { stat: 'dr', add: 0.2, dur: 4, key: 'oathwall' });
      if (a !== u) b.fx('oathBond', { u, target: a });
    }
    const dmg = mag(u, [150, 225, 360]);
    for (const e of b.enemiesNear(u, u, 1.5)) {
      b.damage(u, e, dmg, 'magic');
      const [dx, dz] = dirTo(u, e.x, e.z);
      pushAlong(b, e, dx, dz, 1.1, 0.3);
    }
  },
};

// ---------------------------------------------------------------- Elowen (antlered archer, Hunter / Oracle)
/** rotations of +-20 degrees (cos, sin) for the three-arrow fan */
const FAN: [number, number][] = [[1, 0], [0.9397, 0.342], [0.9397, -0.342]];
const elowen: Kit = {
  projectile: 'hazelArrow',
  init(b, u) {
    u.onAttackHit.push((b, self) => {
      self.mem.bloom = (self.mem.bloom ?? 0) + 1;
      if (self.mem.bloom % 4) return;
      const a = b.lowestAlly(self);
      if (!a || a.hp >= a.maxHp) return;
      b.fx('heartwood', { u: self, target: a });
      const amt = self.v([45, 65, 100]) * ap(self);
      b.schedule(8, () => b.heal(a, amt, self));
    });
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const [dx, dz] = dirTo(u, t.x, t.z);
    const dmg = mag(u, [130, 195, 300]);
    FAN.forEach(([c, s], i) => {
      const fx = dx * c - dz * s, fz = dx * s + dz * c;
      const ex = u.x + fx * 5, ez = u.z + fz * 5;
      const hit = i === 0 ? t : enemiesOnSegment(b, u, u.x, u.z, ex, ez, 0.45).sort((p, q) => b.wd(u, p) - b.wd(u, q))[0];
      const end = clampArena({ x: ex, z: ez });
      b.projectile(u, hit ?? null, 'thornArrow', 15, (b, tt) => {
        if (!tt) return;
        b.damage(u, tt, dmg, 'magic');
        b.status(tt, 'root', 1, 0, u.uid);
      }, hit ? {} : { tx: end.x, tz: end.z });
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 1.5);
    u.mem.sx = c.x;
    u.mem.sz = c.z;
    return c.uid >= 0 ? c.uid : b.nearestEnemy(u)?.uid ?? -1;
  },
  special(b, u) {
    const t = { x: u.mem.sx ?? u.x, z: u.mem.sz ?? u.z };
    const [dx, dz] = dirTo(u, t.x, t.z);
    const len = Math.sqrt((t.x - u.x) ** 2 + (t.z - u.z) ** 2) + 2;
    const sx = u.x - dx * 0.8, sz = u.z - dz * 0.8;
    const end = clampArena({ x: u.x + dx * len, z: u.z + dz * len });
    b.fx('spiritStag', { u, x: sx, z: sz, data: { tx: end.x, tz: end.z } });
    const dmg = mag(u, [260, 390, 600]), heal = mag(u, [150, 225, 350]);
    // the stag gallops at ~8 units/s: things it passes are struck in order
    const when = (p: P) => 3 + Math.round(Math.sqrt((p.x - sx) ** 2 + (p.z - sz) ** 2) * 3.6);
    for (const e of enemiesOnSegment(b, u, sx, sz, end.x, end.z, 0.85)) {
      b.schedule(when(e), () => {
        if (!e.alive) return;
        b.damage(u, e, dmg, 'magic');
        b.status(e, 'knockup', 0.6, 0, u.uid);
      });
    }
    const w2 = 0.85 * 0.85, lx = end.x - sx, lz = end.z - sz, l2 = lx * lx + lz * lz || 1;
    for (const a of b.allies(u)) {
      const k = Math.max(0, Math.min(1, ((a.x - sx) * lx + (a.z - sz) * lz) / l2));
      const px = sx + lx * k - a.x, pz = sz + lz * k - a.z;
      if (px * px + pz * pz > w2 && a !== u) continue;
      b.schedule(when(a), () => { if (a.alive) { b.heal(a, heal, u); b.fx('stagBlessing', { u, target: a }); } });
    }
  },
};

// ---------------------------------------------------------------- Rook (scarecrow, Arcanist / Hunter)
const rook: Kit = {
  projectile: 'lanternEmber',
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.attacks % 3 === 0) {
      b.fx('crowPeck', { u, target: t });
      const dmg = mag(u, [40, 60, 90]);
      b.schedule(9, () => {
        if (!t.alive) return;
        b.damage(u, t, dmg, 'magic', { tag: 'crow' });
        b.status(t, 'mark', 3, 0.12, u.uid);
      });
    }
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    b.fx('crowSwarm', { u, target: t, data: { dur: 1.5 } });
    const dmg = mag(u, [170, 255, 400]) / 3;
    b.status(t, 'silence', 1.5, 0, u.uid);
    repeat(b, 3, 0.5, () => {
      if (!t.alive) return;
      for (const e of b.enemiesNear(u, t, 1)) b.damage(u, e, dmg, 'magic', { tag: 'crows' });
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2.5);
    u.mem.sx = c.x;
    u.mem.sz = c.z;
    return c.uid >= 0 ? c.uid : b.nearestEnemy(u)?.uid ?? -1;
  },
  special(b, u) {
    const at = { x: u.mem.sx ?? u.x, z: u.mem.sz ?? u.z };
    const hits = b.enemiesNear(u, at, 2.5).sort((p, q) => b.wd(at, p) - b.wd(at, q) || p.uid - q.uid);
    b.fx('harvestMoon', { u, x: at.x, z: at.z, data: { n: hits.length } });
    const dmg = mag(u, [200, 300, 480]), dps = mag(u, [40, 60, 90]);
    hits.forEach((e, i) => {
      b.schedule(10 + i * 3, () => {
        if (!e.alive) return;
        b.fx('crowDive', { u, target: e, data: { i } });
        b.schedule(5, () => {
          if (!e.alive) return;
          b.damage(u, e, dmg, 'magic');
          b.status(e, 'burn', 3, dps, u.uid);
        });
      });
    });
  },
};

// ---------------------------------------------------------------- Hilde (dwarf gunner, Ironclad / Hunter)
const hilde: Kit = {
  projectile: 'blunderShot',
  init(b, u) {
    u.onTick.push((b, self) => {
      const still = b.tick - self.lastMoved >= 45 && !self.motion;
      if (still && !self.mem.planted) {
        self.mem.planted = 1;
        const v = self.v([20, 30, 45]);
        b.buff(self, { stat: 'armor', add: v, dur: -1, key: 'plantA' });
        b.buff(self, { stat: 'mr', add: v, dur: -1, key: 'plantM' });
        b.buff(self, { stat: 'as', mul: 1.15, dur: -1, key: 'plantS' });
        b.fx('hildePlant', { u: self });
      } else if (!still && self.mem.planted) {
        self.mem.planted = 0;
        self.buffs = self.buffs.filter((x) => x.key !== 'plantA' && x.key !== 'plantM' && x.key !== 'plantS');
      }
    });
  },
  attackHit(b, u, t) {
    const d = b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    const near = b.enemiesNear(u, t, 0.8).filter((e) => e !== t);
    for (const e of near) b.damage(u, e, d * 0.4, 'phys', { tag: 'x:splash' });
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target);
    const [dx, dz] = dirTo(u, t?.x ?? a.tx, t?.z ?? a.tz);
    b.fx('grapeshot', { u, x: u.x, z: u.z, data: { fx: dx, fz: dz } });
    const dmg = mag(u, [180, 270, 420]);
    const hits = b.enemies(u).filter((e) => {
      const ex = e.x - u.x, ez = e.z - u.z, d = Math.sqrt(ex * ex + ez * ez);
      return d <= 3.4 && (d < 0.6 || (ex * dx + ez * dz) / d > 0.5);
    });
    b.schedule(2, () => {
      for (const e of hits) {
        if (!e.alive) continue;
        b.damage(u, e, dmg, 'phys');
        pushAlong(b, e, e.x - u.x, e.z - u.z, 0.9, 0.3);
      }
    });
    b.shove(u, -dx, -dz, 2.2);
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 1.2);
    return c.uid >= 0 ? c.uid : b.nearestEnemy(u)?.uid ?? -1;
  },
  special(b, u, a) {
    // three shells, one per beat of the volley (0.14 s apart), on the three densest spots
    const picks: Unit[] = [];
    const scored = b.enemies(u).map((e) => ({ e, n: b.enemiesNear(u, e, 1.2).length })).sort((p, q) => q.n - p.n || p.e.uid - q.e.uid);
    const first = b.byId.get(a.target);
    if (first?.alive) picks.push(first);
    for (const s of scored) {
      if (picks.length >= 3) break;
      if (picks.some((p) => b.wd(p, s.e) < 1.2)) continue;
      picks.push(s.e);
    }
    while (picks.length && picks.length < 3) picks.push(picks[picks.length % Math.max(1, picks.length)]);
    const dmg = mag(u, [200, 300, 460]);
    picks.forEach((t, i) => {
      const at = { x: t.x, z: t.z };
      b.schedule(i * 4, () => {
        if (!u.alive) return;
        b.projectile(u, null, 'mortarShell', 5, (b, _t, x, z) => {
          b.fx('mortarBlast', { u, x, z, data: { r: 1.2, i } });
          for (const e of b.enemiesNear(u, { x, z }, 1.2)) {
            b.damage(u, e, dmg, 'magic');
            b.status(e, 'stun', 1, 0, u.uid);
          }
        }, { tx: at.x + (i - 1) * 0.15, tz: at.z, minTime: 0.75, y: 1.4 });
      });
    });
  },
};

// ---------------------------------------------------------------- Sayo (fox ronin, Blademaster / Oracle)
const sayo: Kit = {
  init(b, u) {
    u.mem.tal = u.v([2, 2, 3]);
    u.onDamaged.push((b, self, src, amt) => {
      if (!self.mem.tal || !src || src === self || amt <= self.maxHp * 0.1) return;
      self.mem.tal--;
      undo(self, amt);
      b.fx('talisman', { u: self, data: { left: self.mem.tal } });
    });
  },
  attackVariant: (b, u) => ((u.attacks + 1) % 3 === 0 ? 1 : 0),
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.attacks % 3 === 0) {
      b.fx('foxSpin', { u, x: u.x, z: u.z });
      for (const e of b.enemiesNear(u, u, 1.2)) if (e !== t) b.damage(u, e, u.stat('ad') * 0.7, 'phys', { tag: 'spin' });
    }
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const ax = u.x, az = u.z;
    const c = spotBeside(b, t, u, true, u.rad, u);
    b.moveTo(u, c.x, c.z, 'dash', 0.2);
    const hits = enemiesOnSegment(b, u, ax, az, c.x, c.z, 0.8);
    if (!hits.includes(t) && t.alive) hits.push(t);
    b.fx('foxfireDraw', { u, x: ax, z: az, data: { tx: c.x, tz: c.z } });
    const dmg = mag(u, [200, 300, 480]) + u.stat('ad'), dps = mag(u, [30, 45, 70]);
    b.schedule(6, () => {
      let dealt = 0;
      for (const e of hits) {
        if (!e.alive) continue;
        dealt += b.damage(u, e, dmg, 'phys');
        b.status(e, 'burn', 2, dps, u.uid);
      }
      if (dealt > 0) b.heal(u, dealt * 0.25, u);
    });
  },
  special(b, u) {
    const near = b.enemies(u).filter((e) => b.dist(u, e) <= 4).sort((p, q) => b.wd(u, p) - b.wd(u, q) || p.uid - q.uid).slice(0, 5);
    b.fx('kitsuneBloom', { u, data: { n: 9 } });
    b.buff(u, { stat: 'as', mul: 1.3, dur: 4, key: 'kitsune' });
    if (!near.length) return;
    const dmg = mag(u, [90, 135, 210]);
    for (let i = 0; i < 9; i++) {
      const e = near[i % near.length];
      b.schedule(8 + i * 3, () => {
        if (!u.alive) return;
        const t = e.alive ? e : b.nearestEnemy(u);
        if (!t) return;
        b.projectile(u, t, 'foxWisp', 8, (b, tt) => { if (tt) b.damage(u, tt, dmg, 'magic', { tag: 'wisp' }); }, { data: { i }, y: 1.2 });
      });
    }
  },
};

// ---------------------------------------------------------------- Tomo (shrine tortoise, Ironclad / Oracle)
const tomo: Kit = {
  init(b, u) {
    u.onDamaged.push((b, self) => {
      if (self.mem.shell || !self.alive || self.hp > self.maxHp * 0.4) return;
      self.mem.shell = 1;
      b.buff(self, { stat: 'dr', add: 0.8, dur: 2, key: 'shellUp' });
      b.fx('shellUp', { u: self, data: { dur: 2 } });
      const per = (self.maxHp * self.v([0.15, 0.2, 0.3])) / 4;
      repeat(b, 4, 0.5, () => { if (self.alive) b.heal(self, per, self); });
    });
  },
  cast(b, u) {
    b.fx('templeBell', { u, x: u.x, z: u.z, data: { r: 2 } });
    const heal = mag(u, [150, 220, 350]), dmg = mag(u, [80, 120, 190]);
    for (const a of b.alliesNear(u, u, 2)) {
      b.heal(a, heal, u);
      b.buff(a, { stat: 'armor', add: 25, dur: 4, key: 'bell' });
      if (a !== u) b.fx('bellBlessing', { u, target: a });
    }
    for (const e of b.enemiesNear(u, u, 1.5)) {
      b.damage(u, e, dmg, 'magic');
      b.status(e, 'stun', 1, 0, u.uid);
    }
  },
  special(b, u) {
    const at = { x: u.x, z: u.z };
    b.fx('sanctuaryShell', { u, x: at.x, z: at.z, data: { r: 2, dur: 4 } });
    repeat(b, 8, 0.5, () => {
      for (const a of b.alliesNear(u, at, 2)) b.buff(a, { stat: 'dr', add: 0.3, dur: 0.55, key: 'sanctuary' });
    });
    b.schedule(4 * SEC, () => {
      b.fx('sanctuaryBloom', { u, x: at.x, z: at.z, data: { r: 2 } });
      for (const a of b.alliesNear(u, at, 2)) b.heal(a, a.maxHp * 0.2, u);
    });
  },
};

// ---------------------------------------------------------------- Vesper (moth huntress, Blademaster / Hunter)
function dust(b: Battle, u: Unit, e: Unit, n: number) {
  if (!e.alive) return;
  e.mem.dust = (e.mem.dust ?? 0) + n;
  if (e.mem.dust < 4) return;
  e.mem.dust = 0;
  b.status(e, 'poison', 3, mag(u, [60, 90, 140]), u.uid);
  b.fx('dustBloom', { u, target: e });
}
const vesper: Kit = {
  projectile: 'glaive',
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    dust(b, u, t, 1);
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const chain: Unit[] = [t];
    while (chain.length < 4) {
      const last = chain[chain.length - 1];
      const n = b.enemies(u).filter((e) => !chain.includes(e) && b.wd(e, last) <= 3).sort((p, q) => b.wd(p, last) - b.wd(q, last) || p.uid - q.uid)[0];
      if (!n) break;
      chain.push(n);
    }
    const dmg = mag(u, [160, 240, 380]) + u.stat('ad') * 0.5;
    b.projectile(u, t, 'glaiveBig', 15, () => {
      chain.forEach((e, i) => {
        b.schedule(i * 5, () => {
          if (i > 0) b.fx('ricochet', { u: chain[i - 1], target: e, data: { i } });
          b.schedule(i > 0 ? 4 : 0, () => {
            if (!e.alive) return;
            b.damage(u, e, dmg, 'phys');
            dust(b, u, e, 2);
          });
        });
      });
      b.schedule(chain.length * 5 + 4, () => b.fx('glaiveReturn', { u, target: chain[chain.length - 1] }));
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 1.5);
    return c.uid >= 0 ? c.uid : b.nearestEnemy(u)?.uid ?? -1;
  },
  specialStart(b, u, a) {
    b.status(u, 'untargetable', (a.impact - a.start) / SEC, 0, u.uid);
    const t = b.byId.get(a.target);
    if (!t) return;
    u.mem.dx = t.x;
    u.mem.dz = t.z;
    const c = spotBeside(b, t, u, false, u.rad, u);
    b.fx('eclipseRise', { u, x: t.x, z: t.z });
    b.moveTo(u, c.x, c.z, 'leap', (a.impact - a.start) / SEC, 4.5);
  },
  special(b, u) {
    const at = { x: u.mem.dx ?? u.x, z: u.mem.dz ?? u.z };
    b.fx('eclipseDive', { u, x: at.x, z: at.z, data: { r: 1.5 } });
    const dmg = mag(u, [380, 570, 1700]);
    for (const e of b.enemiesNear(u, at, 1.5)) {
      b.damage(u, e, dmg, 'magic');
      b.status(e, 'knockup', 0.75, 0, u.uid);
      dust(b, u, e, 4);
    }
  },
};

// ---------------------------------------------------------------- Grimmet (rune golem, Ironclad / Arcanist)
const grimmet: Kit = {
  init(b, u) {
    u.mem.heat = 0;
    u.onDamaged.push((b, self, src, amt) => {
      if (!src || src === self) return;
      const cap = self.v([300, 450, 1200]);
      const was = self.mem.heat;
      self.mem.heat = Math.min(cap, was + amt * 0.3);
      // the furnace reports each quarter it fills (drives the chest glow)
      if (Math.floor((self.mem.heat / cap) * 4) > Math.floor((was / cap) * 4)) b.fx('furnaceStoke', { u: self, data: { k: self.mem.heat / cap } });
    });
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target);
    const [dx, dz] = dirTo(u, t?.x ?? a.tx, t?.z ?? a.tz);
    const end = clampArena({ x: u.x + dx * 3.8, z: u.z + dz * 3.8 });
    const heat = u.mem.echoing ? 0 : u.mem.heat;
    if (!u.mem.echoing) u.mem.heat = 0;
    const cap = u.v([300, 450, 1200]);
    b.fx('forgeBeam', { u, x: u.x, z: u.z, data: { tx: end.x, tz: end.z, heat: heat / cap } });
    const dmg = mag(u, [220, 330, 520]) + heat;
    const hits = enemiesOnSegment(b, u, u.x, u.z, end.x, end.z, 0.6);
    for (const e of hits) b.schedule(2 + Math.round(b.wd(u, e) * 1.2), () => { if (e.alive) b.damage(u, e, dmg, 'magic'); });
  },
  special(b, u) {
    b.fx('earthforge', { u, x: u.x, z: u.z, data: { r: 2 } });
    const dmg = mag(u, [300, 450, 1300]);
    const hits = b.enemiesNear(u, u, 2);
    for (const e of hits) {
      b.schedule(Math.round(b.wd(u, e) * 2), () => {
        if (!e.alive) return;
        b.damage(u, e, dmg, 'magic');
        b.status(e, 'knockup', 1, 0, u.uid);
      });
    }
    b.buff(u, { stat: 'armor', add: 40, dur: 5, key: 'earthforgeA' });
    b.buff(u, { stat: 'mr', add: 40, dur: 5, key: 'earthforgeM' });
  },
};

// ---------------------------------------------------------------- Sable (ink wraith, Blademaster / Arcanist)
function inkBorn(b: Battle, self: Unit) {
  self.mem.inked = 1;
  cleanse(self);
  self.action = null;
  b.status(self, 'untargetable', 1, 0, self.uid);
  b.status(self, 'sunk', 1, 0, self.uid);
  b.fx('inkSink', { u: self, x: self.x, z: self.z });
  b.schedule(SEC, () => {
    if (!self.alive) return;
    const far = b.enemies(self).filter((e) => b.dist(self, e) <= 4).sort((p, q) => b.wd(self, q) - b.wd(self, p) || p.uid - q.uid)[0] ?? b.nearestEnemy(self);
    const ox = self.x, oz = self.z;
    if (far) {
      const c = spotBeside(b, far, self, true, self.rad, self);
      b.moveTo(self, c.x, c.z, 'blink', 0.08);
      b.face(self, far.x, far.z);
      self.target = far.uid;
    }
    b.fx('inkRise', { u: self, x: ox, z: oz });
  });
}
const sable: Kit = {
  init(b, u) {
    u.onDamaged.push((b, self) => {
      if (self.mem.inked || !self.alive || self.hp <= 0 || self.hp > self.maxHp * 0.3) return;
      inkBorn(b, self);
    });
    u.beforeDeath.push((b, self) => {
      if (self.mem.inked) return false;
      self.hp = 1;
      inkBorn(b, self);
      return true;
    });
  },
  cast(b, u) {
    const hits = b.enemiesNear(u, u, 1.5).slice(0, 6);
    b.fx('inkLash', { u, x: u.x, z: u.z, data: { n: hits.length } });
    const dmg = mag(u, [180, 270, 700]) + u.stat('ad') * 0.6;
    hits.forEach((e, i) => {
      b.fx('inkTendril', { u, target: e, data: { i } });
      b.schedule(4 + (i % 4), () => {
        if (!e.alive) return;
        b.damage(u, e, dmg, 'phys');
        b.status(e, 'slow', 2, 0.3, u.uid);
      });
    });
  },
  specialTarget(b, u) {
    return b.enemies(u).sort((p, q) => p.hp - q.hp || p.uid - q.uid)[0]?.uid ?? -1;
  },
  special(b, u) {
    const ts = b.enemies(u).filter((e) => e.targetable).sort((p, q) => p.hp - q.hp || p.uid - q.uid).slice(0, 5);
    if (!ts.length) return;
    const dmg = mag(u, [280, 420, 1300]) + u.stat('ad');
    const gap = 7;
    b.status(u, 'untargetable', (ts.length * gap + 10) / SEC, 0, u.uid);
    b.fx('abyssalCalligraphy', { u, data: { n: ts.length, gap } });
    const dealt = new Map<Unit, number>();
    ts.forEach((t, i) => {
      b.schedule(i * gap, () => {
        if (!u.alive || !t.alive) return;
        const ox = u.x, oz = u.z;
        const c = spotBeside(b, t, u, true, u.rad, u);
        b.moveTo(u, c.x, c.z, 'blink', 0.06);
        b.face(u, t.x, t.z);
        b.fx('calligraphyStroke', { u, target: t, x: ox, z: oz, data: { i } });
        dealt.set(t, b.damage(u, t, dmg, 'phys', { canCrit: true }));
      });
    });
    b.schedule(ts.length * gap + 8, () => {
      if (!u.alive) return;
      b.fx('calligraphyBurst', { u, data: { n: dealt.size } });
      for (const [t, d] of dealt) if (t.alive) { b.fx('inkBurst', { u, target: t }); b.damage(u, t, d * 0.3, 'true', { tag: 'x:ink' }); }
    });
  },
};

// ---------------------------------------------------------------- Lumi (jellyfish sage, Arcanist / Oracle)
const lumi: Kit = {
  projectile: 'pearlBolt',
  init(b, u) {
    u.mem.pulseT = 2 * SEC;
    u.onTick.push((b, self) => {
      if (b.tick < self.mem.pulseT) return;
      self.mem.pulseT = b.tick + 3 * SEC;
      const a = b.lowestAlly(self);
      if (!a) return;
      b.fx('biolume', { u: self, target: a });
      b.heal(a, self.v([45, 70, 200]) * ap(self), self);
      a.mana = Math.min(a.stat('mana'), a.mana + 8);
    });
  },
  castTarget(b, u) {
    // the most dangerous enemy in range: highest attack damage, then the nearest
    const c = b.enemies(u).filter((e) => b.dist(u, e) <= 5).sort((p, q) => q.stat('ad') * q.stat('as') - p.stat('ad') * p.stat('as') || p.uid - q.uid)[0];
    return (c ?? b.pickTarget(u))?.uid ?? -1;
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target);
    if (!t || !t.alive) return;
    b.fx('lullabyCast', { u, target: t });
    const dmg = mag(u, [250, 375, 1100]);
    b.projectile(u, t, 'lullabyBubble', 7, (b, tt) => {
      if (!tt) return;
      b.fx('lullabySeal', { u, target: tt, data: { dur: 1.5 } });
      b.damage(u, tt, dmg, 'magic');
      b.status(tt, 'freeze', 1.5, 0, u.uid);
      for (const e of b.enemiesNear(u, tt, 1.2)) if (e !== tt) b.status(e, 'chill', 2, 0, u.uid);
    }, { minTime: 0.4 });
  },
  special(b, u) {
    b.fx('abyssalBloom', { u, x: u.x, z: u.z });
    const dmg = mag(u, [280, 420, 1250]);
    // the wave rolls out from Lumi: farther units are touched a little later
    for (const e of b.enemies(u)) {
      b.schedule(6 + Math.round(b.wd(u, e) * 2.5), () => {
        if (!e.alive) return;
        b.damage(u, e, dmg, 'magic');
        b.status(e, 'chill', 3, 0, u.uid);
      });
    }
    for (const a of b.allies(u)) b.schedule(6 + Math.round(b.wd(u, a) * 2.5), () => { if (a.alive) { b.heal(a, a.maxHp * 0.2, u); b.fx('bloomMend', { u, target: a }); } });
  },
};

export const KITS: Record<HeroId, Kit> = { halvard, elowen, rook, hilde, sayo, tomo, vesper, grimmet, sable, lumi };
