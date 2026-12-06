/**
 * Hero kits: passive, basic attack, ability (mana) and special (gauge, once
 * per battle). Visual choreography is driven by the fx names emitted here.
 */
import type { Kit, Unit } from '../battle';
import type { HeroId } from '../../data/heroes';
import { ap, mag, cellBeside, enemiesOnSegment, pullToward, repeat } from './util';
import { hexX, hexZ, hexDist } from '../hex';

const SEC = 30;

// ---------------------------------------------------------------- Garrick
const garrick: Kit = {
  init(b, u) {
    u.onDamaged.push((b, self) => {
      if (self.mem.vow || self.hp > self.maxHp * 0.5 || self.hp <= 0 || !self.alive) return;
      self.mem.vow = 1;
      b.shieldUnit(self, self.maxHp * self.v([0.25, 0.3, 0.4]), 4, self, 'vow');
      b.fx('garrickVow', { u: self });
    });
  },
  attackVariant: (b, u) => ((u.attacks + 1) % 3 === 0 ? 1 : 0),
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.attacks % 3 === 0) {
      b.status(t, 'stun', 0.6, 0, u.uid);
      b.fx('shieldBash', { u, target: t });
    }
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const ax = u.x, az = u.z;
    const c = cellBeside(b, t, u, true);
    if (c) b.placeAt(u, c.col, c.row, 'dash', 0.28);
    const hits = enemiesOnSegment(b, u, ax, az, u.x, u.z, 0.85);
    if (!hits.includes(t) && t.alive) hits.push(t);
    b.fx('garrickCharge', { u, x: ax, z: az, data: { tx: u.x, tz: u.z } });
    // values are fixed at cast time so echoes (reduced power) keep their reduced damage
    const dmg = mag(u, [160, 240, 380]) + u.stat('ad') * 0.6;
    b.schedule(6, () => {
      for (const e of hits) {
        b.damage(u, e, dmg, 'phys');
        b.status(e, 'knockup', 0.75, 0, u.uid);
      }
    });
    b.buff(u, { stat: 'armor', add: 30, dur: 4, key: 'bulwark' });
  },
  special(b, u) {
    const col = u.col, row = u.row;
    b.fx('sunDome', { u, x: u.x, z: u.z, data: { dur: 4, r: 2 } });
    const dps = mag(u, [40, 60, 100]);
    repeat(b, 8, 0.5, () => {
      if (!u.alive) return;
      for (const a of b.alliesNear(u, col, row, 2)) b.buff(a, { stat: 'dr', add: 0.35, dur: 0.55, key: 'dome' });
      // enemies inside the dome stay taunted onto Garrick while they remain in it
      for (const e of b.enemiesNear(u, col, row, 2)) {
        b.status(e, 'taunt', 0.6, 0, u.uid);
        b.damage(u, e, dps * 0.5, 'magic', { tag: 'dome' });
      }
    });
  },
};

// ---------------------------------------------------------------- Valka
const valka: Kit = {
  projectile: 'harpoon',
  init(b, u) {
    u.onDamaged.push((b, self, src) => {
      if (!src) return;
      if (self.mem.frostUntil > b.tick) b.status(src, 'chill', 2, 0, self.uid);
      self.hitsTaken++;
      if (self.hitsTaken % 4 === 0) {
        const v = self.v([25, 35, 50]);
        b.buff(self, { stat: 'armor', add: v, dur: 3, key: 'frostA' });
        b.buff(self, { stat: 'mr', add: v, dur: 3, key: 'frostM' });
        self.mem.frostUntil = b.tick + 3 * SEC;
        b.fx('frostArmor', { u: self, data: { dur: 3 } });
      }
    });
  },
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    b.status(t, 'chill', 2, 0, u.uid);
  },
  castTarget: (b, u) => (b.farthestEnemy(u, 4) ?? b.pickTarget(u))?.uid ?? -1,
  cast(b, u, a) {
    const t = b.byId.get(a.target);
    if (!t || !t.alive) return;
    b.fx('hookChain', { u, target: t });
    const dmg = mag(u, [180, 270, 420]);
    b.projectile(u, t, 'hook', 16, (b, tt) => {
      if (!tt) return;
      b.damage(u, tt, dmg, 'magic');
      if (!tt.alive || !u.alive) return;
      const c = hexDist(u.col, u.row, tt.col, tt.row) > 1 ? cellBeside(b, u, tt, false) : null;
      if (c && hexDist(c.col, c.row, u.col, u.row) === 1 && tt.ccImmune <= 0) b.placeAt(tt, c.col, c.row, 'pull', 0.35);
      b.status(tt, 'stun', 1.35, 0, u.uid);
      b.fx('hookYank', { u, target: tt });
    });
  },
  special(b, u) {
    const fx = u.fx, fz = u.fz;
    b.fx('avalanche', { u, x: u.x, z: u.z, data: { fx, fz } });
    const hits = b.enemies(u).filter((e) => {
      const dx = e.x - u.x, dz = e.z - u.z;
      const d = Math.hypot(dx, dz);
      return d <= 3.4 && (d < 0.5 || (dx * fx + dz * fz) / d > 0.45);
    });
    b.schedule(4, () => {
      for (const e of hits) {
        b.damage(u, e, mag(u, [240, 360, 560]), 'magic');
        b.status(e, 'freeze', 1.5, 0, u.uid);
      }
    });
  },
};

// ---------------------------------------------------------------- Vex
const vex: Kit = {
  projectile: 'chakram',
  attackVariant: (b, u) => ((u.attacks + 1) % 3 === 0 ? 1 : 0),
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.attacks % 3 === 0) {
      const others = b.enemies(u).filter((e) => e !== t).sort((a, c) => hexDist(a.col, a.row, t.col, t.row) - hexDist(c.col, c.row, t.col, t.row) || a.uid - c.uid).slice(0, 2);
      let prev = t;
      others.forEach((e, i) => {
        const from = prev;
        b.schedule(2 + i * 3, () => {
          b.fx('arc', { u: from, target: e });
          b.damage(u, e, mag(u, [60, 90, 140]), 'magic', { tag: 'arc' });
        });
        prev = e;
      });
    }
  },
  castTarget(b, u) {
    const c = b.enemies(u).filter((e) => b.dist(u, e) <= 4).sort((a, c) => a.hp - c.hp || a.uid - c.uid)[0];
    return (c ?? b.pickTarget(u))?.uid ?? -1;
  },
  castStart(b, u, a) {
    const t = b.byId.get(a.target);
    if (!t) return;
    const c = cellBeside(b, t, u, true);
    b.fx('thunderBlinkOut', { u, x: u.x, z: u.z });
    if (c) b.placeAt(u, c.col, c.row, 'blink', 0.12);
    b.face(u, t.x, t.z);
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target);
    b.buff(u, { stat: 'as', mul: 1.4, dur: 3, key: 'thunder' });
    if (!t || !t.alive) return;
    b.fx('thunderstep', { u, target: t });
    b.damage(u, t, mag(u, [200, 300, 460]) + u.stat('ad') * 0.8, 'phys', { canCrit: true });
  },
  special(b, u, a) {
    const first = b.byId.get(a.target) ?? b.nearestEnemy(u);
    if (!first) return;
    const chain: Unit[] = [first];
    while (chain.length < 6) {
      const last = chain[chain.length - 1];
      const n = b.enemies(u).filter((e) => !chain.includes(e)).sort((x, y) => hexDist(x.col, x.row, last.col, last.row) - hexDist(y.col, y.row, last.col, last.row) || x.uid - y.uid)[0];
      if (!n) break;
      chain.push(n);
    }
    b.fx('stormwheel', { u, data: { n: chain.length } });
    chain.forEach((e, i) => {
      b.schedule(4 + i * 4, () => {
        b.fx('stormwheelHit', { u: i === 0 ? u : chain[i - 1], target: e, data: { i } });
        if (e.alive) b.damage(u, e, mag(u, [120, 180, 280]), 'magic', { tag: 'lightning' });
      });
    });
  },
};

// ---------------------------------------------------------------- Mirelle
const mirelle: Kit = {
  projectile: 'tideArrow',
  init(b, u) {
    u.onAttackHit.push((b, self) => {
      const a = b.lowestAlly(self);
      if (a && a.hp < a.maxHp) {
        b.heal(a, self.v([25, 35, 55]) * ap(self), self);
        b.fx('tideHeal', { u: self, target: a });
      }
    });
  },
  castTarget: (b, u) => (b.lowestAlly(u) ?? u).uid,
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? u;
    const col = t.col, row = t.row;
    b.fx('healingRain', { u, x: hexX(col, row), z: hexZ(col, row), data: { dur: 3, r: 2 } });
    const heal = mag(u, [220, 320, 480]) / 6, dmg = mag(u, [110, 160, 240]) / 6;
    repeat(b, 6, 0.5, () => {
      for (const x of b.alliesNear(u, col, row, 2)) b.heal(x, heal, u);
      for (const e of b.enemiesNear(u, col, row, 2)) b.damage(u, e, dmg, 'magic', { tag: 'rain' });
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    const e = b.enemies(u).find((x) => x.col === c.col && x.row === c.row);
    return (e ?? b.nearestEnemy(u))?.uid ?? -1;
  },
  special(b, u, a) {
    const t = b.byId.get(a.target) ?? b.nearestEnemy(u);
    if (!t) return;
    const col = t.col, row = t.row, x = t.x, z = t.z;
    const total = mag(u, [300, 450, 700]);
    b.projectile(u, null, 'maelstromArrow', 14, () => {
      b.fx('maelstrom', { u, x, z, data: { dur: 2, r: 2 } });
      repeat(b, 5, 0.4, (i) => {
        if (i % 2 === 0) for (const e of b.enemiesNear(u, col, row, 2)) pullToward(b, e, col, row, 0.3);
        for (const e of b.enemiesNear(u, col, row, 2)) b.damage(u, e, total / 5, 'magic', { tag: 'maelstrom' });
      });
    }, { tx: x, tz: z, y: 1.2 });
  },
};

// ---------------------------------------------------------------- Korrin
const korrin: Kit = {
  init(b, u) {
    u.onCast.push((b, self) => {
      self.mem.runes = Math.min(5, (self.mem.runes ?? 0) + 1);
      const v = 12 * self.mem.runes;
      b.buff(self, { stat: 'armor', add: v, dur: -1, key: 'runesA' });
      b.buff(self, { stat: 'mr', add: v, dur: -1, key: 'runesM' });
      b.fx('runicPlating', { u: self, data: { n: self.mem.runes } });
    });
  },
  cast(b, u) {
    b.fx('runeQuake', { u, x: u.x, z: u.z, data: { r: 1 } });
    for (const e of b.enemiesNear(u, u.col, u.row, 1)) {
      b.damage(u, e, mag(u, [180, 270, 420]), 'magic');
      b.status(e, 'stun', 1, 0, u.uid);
    }
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    u.mem.lc = c.col;
    u.mem.lr = c.row;
    return b.enemies(u).find((x) => x.col === c.col && x.row === c.row)?.uid ?? -1;
  },
  specialStart(b, u, a) {
    const c = cellBeside(b, { col: u.mem.lc ?? u.col, row: u.mem.lr ?? u.row }, u, false);
    if (c) b.placeAt(u, c.col, c.row, 'leap', (a.impact - a.start) / SEC, 2.6);
  },
  special(b, u) {
    const col = u.mem.lc ?? u.col, row = u.mem.lr ?? u.row;
    b.fx('mountainsWrath', { u, x: hexX(col, row), z: hexZ(col, row), data: { r: 2 } });
    for (const e of b.enemiesNear(u, col, row, 2)) {
      b.damage(u, e, mag(u, [340, 510, 800]), 'magic');
      b.status(e, 'knockup', 1.25, 0, u.uid);
    }
  },
};

// ---------------------------------------------------------------- Lirael
const lirael: Kit = {
  init(b, u) {
    b.buff(u, { stat: 'vamp', add: 0.2, dur: -1, key: 'sanguine' });
    u.onHealed.push((b, self, _h, over) => {
      if (over <= 1) return;
      const cap = self.v([200, 300, 450]);
      const cur = self.shields.find((s) => s.key === 'sanguine');
      const amt = Math.min(cap, (cur?.amt ?? 0) + over);
      self.shields = self.shields.filter((s) => s.key !== 'sanguine');
      self.shields.push({ amt, until: b.tick + 6 * SEC, key: 'sanguine' });
    });
  },
  cast(b, u) {
    b.fx('crimsonWaltz', { u, x: u.x, z: u.z });
    let total = 0;
    for (const e of b.enemiesNear(u, u.col, u.row, 1)) total += b.damage(u, e, mag(u, [170, 250, 380]), 'magic');
    if (total > 0) for (const a of b.alliesNear(u, u.col, u.row, 2)) {
      b.heal(a, total * 0.3, u);
      if (a !== u) b.fx('bloodLink', { u, target: a });
    }
  },
  special(b, u) {
    b.fx('bloodMoon', { u, data: { dur: 4 } });
    let total = 0;
    for (const e of b.enemies(u)) {
      const tot = e.maxHp * 0.1 * Math.min(1.5, ap(u));
      b.status(e, 'bleed', 4, tot / 4, u.uid);
      total += tot;
    }
    repeat(b, 8, 0.5, () => {
      const al = b.allies(u);
      for (const a of al) b.heal(a, (total * 0.5) / 8 / Math.max(1, al.length), u);
    });
  },
};

// ---------------------------------------------------------------- Seren
const seren: Kit = {
  init(b, u) {
    u.onCast.push((b, self) => { self.mem.rift = 3; });
  },
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.mem.rift > 0 && t.alive) {
      u.mem.rift--;
      b.damage(u, t, mag(u, [60, 90, 150]), 'magic', { tag: 'rift' });
      b.fx('riftHit', { u, target: t });
    }
  },
  castTarget: (b, u) => (b.farthestEnemy(u, 4) ?? b.pickTarget(u))?.uid ?? -1,
  cast(b, u, a) {
    const t = b.byId.get(a.target);
    if (!t || !t.alive) return;
    const ox = u.x, oz = u.z, oc = u.col, or = u.row;
    const c = cellBeside(b, t, u, true);
    if (c) b.placeAt(u, c.col, c.row, 'dash', 0.18);
    b.fx('riftLunge', { u, target: t, x: ox, z: oz, data: { tx: u.x, tz: u.z } });
    b.damage(u, t, mag(u, [300, 450, 800]), 'magic');
    for (const e of enemiesOnSegment(b, u, ox, oz, u.x, u.z, 0.6)) if (e !== t) b.damage(u, e, mag(u, [100, 150, 260]), 'magic');
    const burn = 30 * ap(u);
    repeat(b, 4, 0.5, () => {
      for (const e of b.enemiesNear(u, oc, or, 1)) b.damage(u, e, burn, 'magic', { tag: 'riftBurn' });
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    u.mem.hc = c.col;
    u.mem.hr = c.row;
    return b.enemies(u).find((x) => x.col === c.col && x.row === c.row)?.uid ?? -1;
  },
  special(b, u) {
    const col = u.mem.hc ?? u.col, row = u.mem.hr ?? u.row;
    b.fx('eventHorizon', { u, x: hexX(col, row), z: hexZ(col, row), data: { dur: 1.5, r: 2 } });
    repeat(b, 3, 0.5, () => {
      for (const e of b.enemiesNear(u, col, row, 3)) pullToward(b, e, col, row, 0.35);
    });
    b.schedule(45, () => {
      b.fx('horizonCollapse', { u, x: hexX(col, row), z: hexZ(col, row), data: { r: 2 } });
      for (const e of b.enemiesNear(u, col, row, 2)) b.damage(u, e, mag(u, [420, 650, 1100]), 'magic');
    });
  },
};

// ---------------------------------------------------------------- Oakheart
const oakheart: Kit = {
  init(b, u) {
    u.onTick.push((b, self) => {
      // pulses every 0.5s (one heal event instead of 15 tiny ones)
      if (b.tick % 15 || b.tick - self.lastMoved <= 20 || self.hp >= self.maxHp) return;
      b.heal(self, self.maxHp * self.v([0.02, 0.025, 0.03]) * 0.5, self);
    });
  },
  cast(b, u) {
    b.fx('thornwall', { u, x: u.x, z: u.z, data: { r: 2 } });
    for (const e of b.enemiesNear(u, u.col, u.row, 2)) {
      b.damage(u, e, mag(u, [150, 225, 350]), 'magic');
      b.status(e, 'root', 1.5, 0, u.uid);
    }
    for (const a of b.alliesNear(u, u.col, u.row, 2)) b.shieldUnit(a, mag(u, [200, 300, 500]), 4, u, 'thorn');
  },
  special(b, u) {
    const col = u.col, row = u.row;
    b.fx('grove', { u, x: u.x, z: u.z, data: { dur: 5, r: 3 } });
    repeat(b, 10, 0.5, (i) => {
      for (const a of b.alliesNear(u, col, row, 3)) b.heal(a, a.maxHp * 0.02, u);
      if (i % 4 === 0) for (const e of b.enemiesNear(u, col, row, 3)) b.status(e, 'root', 1, 0, u.uid);
    });
  },
};

// ---------------------------------------------------------------- Sol
const sol: Kit = {
  projectile: (b, u, v) => (v === 1 ? 'fireball' : 'firebolt'),
  attackVariant: (b, u) => ((u.attacks + 1) % 5 === 0 ? 1 : 0),
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    b.status(t, 'burn', 3, t.maxHp * 0.02, u.uid);
    if (u.attacks % 5 === 0) {
      b.fx('fireBlast', { u, x: t.x, z: t.z, data: { r: 1 } });
      for (const e of b.enemiesNear(u, t.col, t.row, 1)) b.damage(u, e, u.stat('ad') * 1.2 * ap(u), 'magic', { tag: 'fireball' });
    }
  },
  cast(b, u) {
    const pool = b.enemies(u);
    const dmg = mag(u, [140, 210, 600]);
    for (let i = 0; i < 5; i++) {
      b.schedule(1 + i * 3, () => {
        const live = pool.filter((e) => e.alive);
        if (!live.length || !u.alive) return;
        const t = live[b.rng.int(live.length)];
        b.projectile(u, t, 'sunflare', 10, (b, tt, x, z) => {
          b.fx('fireBlast', { u, x, z, data: { r: 0.6 } });
          if (tt) {
            b.damage(u, tt, dmg, 'magic');
            for (const e of b.enemiesNear(u, tt.col, tt.row, 1)) if (e !== tt) b.damage(u, e, dmg * 0.4, 'magic');
          }
        }, { data: { i } });
      });
    }
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    u.mem.mc = c.col;
    u.mem.mr = c.row;
    return b.enemies(u).find((x) => x.col === c.col && x.row === c.row)?.uid ?? -1;
  },
  special(b, u) {
    const col = u.mem.mc ?? u.col, row = u.mem.mr ?? u.row;
    const x = hexX(col, row), z = hexZ(col, row);
    b.fx('meteor', { u, x, z, data: { fall: 0.8, r: 2 } });
    const dmg = mag(u, [600, 900, 2400]), burn = 60 * ap(u);
    b.schedule(24, () => {
      b.fx('meteorImpact', { u, x, z, data: { r: 2, dur: 3 } });
      for (const e of b.enemiesNear(u, col, row, 2)) b.damage(u, e, dmg, 'magic');
      repeat(b, 6, 0.5, () => {
        for (const e of b.enemiesNear(u, col, row, 2)) b.status(e, 'burn', 1, burn, u.uid);
      });
    });
  },
};

// ---------------------------------------------------------------- Astra
const astra: Kit = {
  projectile: 'starbolt',
  init(b, u) {
    u.mem.orbT = 30;
    u.onTick.push((b, self) => {
      if (b.tick < self.mem.orbT) return;
      self.mem.orbT = b.tick + 2 * SEC;
      const near = b.enemies(self).filter((e) => b.dist(self, e) <= 4);
      for (let i = 0; i < 3 && near.length; i++) {
        const t = near[b.rng.int(near.length)];
        b.projectile(self, t, 'starOrb', 9, (b, tt) => {
          if (tt) b.damage(self, tt, mag(self, [40, 60, 160]), 'magic', { tag: 'orb' });
        }, { y: 1.6, data: { orb: i } });
      }
    });
  },
  cast(b, u) {
    const al = b.allies(u).sort((a, c) => a.hp / a.maxHp - c.hp / c.maxHp || a.uid - c.uid).slice(0, 3);
    for (const a of al) {
      b.heal(a, mag(u, [260, 380, 1000]), u);
      b.buff(a, { stat: 'amp', mul: 1.2, dur: 4, key: 'starlight' });
      b.fx('starlight', { u, target: a });
    }
  },
  special(b, u) {
    b.fx('supernova', { u, x: u.x, z: u.z });
    b.schedule(6, () => {
      for (const e of b.enemies(u)) {
        b.damage(u, e, mag(u, [380, 560, 1800]), 'magic', { tag: 'supernova' });
        b.status(e, 'stun', 1, 0, u.uid);
      }
      for (const a of b.allies(u)) b.heal(a, a.maxHp * 0.25, u);
    });
  },
};

export const KITS: Record<HeroId, Kit> = { garrick, valka, vex, mirelle, korrin, lirael, seren, oakheart, sol, astra };
