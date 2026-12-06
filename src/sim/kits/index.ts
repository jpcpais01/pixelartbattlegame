/**
 * Hero kits: passive, basic attack, ability (mana) and special (gauge, once
 * per battle). Visual choreography is driven by the fx names emitted here.
 */
import type { Battle, Kit, Unit } from '../battle';
import type { HeroId } from '../../data/heroes';
import { ap, mag, spotBeside, enemiesOnSegment, pullToward, pushAlong, repeat } from './util';
import { hd } from '../hex';
import { WAVE3 } from './wave3';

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
    const c = spotBeside(b, t, u, true, u.rad, u);
    b.moveTo(u, c.x, c.z, 'dash', 0.28);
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
    const at = { x: u.x, z: u.z };
    b.fx('sunDome', { u, x: u.x, z: u.z, data: { dur: 4, r: 2 } });
    const dps = mag(u, [40, 60, 100]);
    repeat(b, 8, 0.5, () => {
      if (!u.alive) return;
      for (const a of b.alliesNear(u, at, 2)) b.buff(a, { stat: 'dr', add: 0.35, dur: 0.55, key: 'dome' });
      // enemies inside the dome stay taunted onto Garrick while they remain in it
      for (const e of b.enemiesNear(u, at, 2)) {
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
      if (b.wd(u, tt) > u.rad + tt.rad + 0.4 && tt.ccImmune <= 0) {
        const c = spotBeside(b, u, tt, false, tt.rad, tt);
        b.moveTo(tt, c.x, c.z, 'pull', 0.35);
      }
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
      const others = b.enemies(u).filter((e) => e !== t).sort((a, c) => hd(a, t) - hd(c, t) || a.uid - c.uid).slice(0, 2);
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
    const c = spotBeside(b, t, u, true, u.rad, u);
    b.fx('thunderBlinkOut', { u, x: u.x, z: u.z });
    b.moveTo(u, c.x, c.z, 'blink', 0.12);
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
      const n = b.enemies(u).filter((e) => !chain.includes(e)).sort((x, y) => hd(x, last) - hd(y, last) || x.uid - y.uid)[0];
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
    const at = { x: t.x, z: t.z };
    b.fx('healingRain', { u, x: at.x, z: at.z, data: { dur: 3, r: 2 } });
    const heal = mag(u, [220, 320, 480]) / 6, dmg = mag(u, [110, 160, 240]) / 6;
    repeat(b, 6, 0.5, () => {
      for (const x of b.alliesNear(u, at, 2)) b.heal(x, heal, u);
      for (const e of b.enemiesNear(u, at, 2)) b.damage(u, e, dmg, 'magic', { tag: 'rain' });
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    return (b.byId.get(c.uid) ?? b.nearestEnemy(u))?.uid ?? -1;
  },
  special(b, u, a) {
    const t = b.byId.get(a.target) ?? b.nearestEnemy(u);
    if (!t) return;
    const x = t.x, z = t.z, at = { x, z };
    const total = mag(u, [300, 450, 700]);
    b.projectile(u, null, 'maelstromArrow', 14, () => {
      b.fx('maelstrom', { u, x, z, data: { dur: 2, r: 2 } });
      repeat(b, 5, 0.4, (i) => {
        if (i % 2 === 0) for (const e of b.enemiesNear(u, at, 2)) pullToward(b, e, at, 0.3);
        for (const e of b.enemiesNear(u, at, 2)) b.damage(u, e, total / 5, 'magic', { tag: 'maelstrom' });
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
    for (const e of b.enemiesNear(u, u, 1)) {
      b.damage(u, e, mag(u, [180, 270, 420]), 'magic');
      b.status(e, 'stun', 1, 0, u.uid);
    }
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    u.mem.lx = c.x;
    u.mem.lz = c.z;
    return c.uid;
  },
  specialStart(b, u, a) {
    const c = spotBeside(b, { x: u.mem.lx ?? u.x, z: u.mem.lz ?? u.z }, u, false, u.rad, u);
    b.moveTo(u, c.x, c.z, 'leap', (a.impact - a.start) / SEC, 2.6);
  },
  special(b, u) {
    const at = { x: u.mem.lx ?? u.x, z: u.mem.lz ?? u.z };
    b.fx('mountainsWrath', { u, x: at.x, z: at.z, data: { r: 2 } });
    for (const e of b.enemiesNear(u, at, 2)) {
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
    for (const e of b.enemiesNear(u, u, 1)) total += b.damage(u, e, mag(u, [170, 250, 380]), 'magic');
    if (total > 0) for (const a of b.alliesNear(u, u, 2)) {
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
    const ox = u.x, oz = u.z, oat = { x: u.x, z: u.z };
    const c = spotBeside(b, t, u, true, u.rad, u);
    b.moveTo(u, c.x, c.z, 'dash', 0.18);
    b.fx('riftLunge', { u, target: t, x: ox, z: oz, data: { tx: u.x, tz: u.z } });
    b.damage(u, t, mag(u, [300, 450, 800]), 'magic');
    for (const e of enemiesOnSegment(b, u, ox, oz, u.x, u.z, 0.6)) if (e !== t) b.damage(u, e, mag(u, [100, 150, 260]), 'magic');
    const burn = 30 * ap(u);
    repeat(b, 4, 0.5, () => {
      for (const e of b.enemiesNear(u, oat, 1)) b.damage(u, e, burn, 'magic', { tag: 'riftBurn' });
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    u.mem.hx = c.x;
    u.mem.hz = c.z;
    return c.uid;
  },
  special(b, u) {
    const at = { x: u.mem.hx ?? u.x, z: u.mem.hz ?? u.z };
    b.fx('eventHorizon', { u, x: at.x, z: at.z, data: { dur: 1.5, r: 2 } });
    repeat(b, 3, 0.5, () => {
      for (const e of b.enemiesNear(u, at, 3)) pullToward(b, e, at, 0.35);
    });
    b.schedule(45, () => {
      b.fx('horizonCollapse', { u, x: at.x, z: at.z, data: { r: 2 } });
      for (const e of b.enemiesNear(u, at, 2)) b.damage(u, e, mag(u, [420, 650, 1100]), 'magic');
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
    for (const e of b.enemiesNear(u, u, 2)) {
      b.damage(u, e, mag(u, [150, 225, 350]), 'magic');
      b.status(e, 'root', 1.5, 0, u.uid);
    }
    for (const a of b.alliesNear(u, u, 2)) b.shieldUnit(a, mag(u, [200, 300, 500]), 4, u, 'thorn');
  },
  special(b, u) {
    const at = { x: u.x, z: u.z };
    b.fx('grove', { u, x: u.x, z: u.z, data: { dur: 5, r: 3 } });
    repeat(b, 10, 0.5, (i) => {
      for (const a of b.alliesNear(u, at, 3)) b.heal(a, a.maxHp * 0.02, u);
      if (i % 4 === 0) for (const e of b.enemiesNear(u, at, 3)) b.status(e, 'root', 1, 0, u.uid);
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
      for (const e of b.enemiesNear(u, t, 1)) b.damage(u, e, u.stat('ad') * 1.2 * ap(u), 'magic', { tag: 'fireball' });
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
            for (const e of b.enemiesNear(u, tt, 1)) if (e !== tt) b.damage(u, e, dmg * 0.4, 'magic');
          }
        }, { data: { i } });
      });
    }
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    u.mem.mx = c.x;
    u.mem.mz = c.z;
    return c.uid;
  },
  special(b, u) {
    const x = u.mem.mx ?? u.x, z = u.mem.mz ?? u.z, at = { x, z };
    b.fx('meteor', { u, x, z, data: { fall: 0.8, r: 2 } });
    const dmg = mag(u, [600, 900, 2400]), burn = 60 * ap(u);
    b.schedule(24, () => {
      b.fx('meteorImpact', { u, x, z, data: { r: 2, dur: 3 } });
      for (const e of b.enemiesNear(u, at, 2)) b.damage(u, e, dmg, 'magic');
      repeat(b, 6, 0.5, () => {
        for (const e of b.enemiesNear(u, at, 2)) b.status(e, 'burn', 1, burn, u.uid);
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

// ---------------------------------------------------------------- Pip
/** the enemy with the most enemies around it, skipping already-chosen spots */
function clusterTargets(b: Battle, u: Unit, n: number, r: number): Unit[] {
  const out: Unit[] = [];
  const pool = b.enemies(u);
  for (let i = 0; i < n && pool.length; i++) {
    let best: Unit | null = null, bs = -1;
    for (const e of pool) {
      const s = b.enemiesNear(u, e, r).filter((x) => !out.includes(x)).length * 10 - b.dist(u, e) * 0.5;
      if (s > bs) { bs = s; best = e; }
    }
    if (!best) break;
    out.push(best);
  }
  while (out.length < n && out.length) out.push(out[out.length - 1]);
  return out;
}

const pip: Kit = {
  projectile: (b, u, v) => (v === 1 ? 'stickyBomb' : 'bomb'),
  attackVariant: (b, u) => ((u.attacks + 1) % 4 === 0 ? 1 : 0),
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.attacks % 4 === 0) {
      b.fx('bombBlast', { u, x: t.x, z: t.z, data: { r: 1, big: 0 } });
      for (const e of b.enemiesNear(u, t, 1)) b.damage(u, e, mag(u, [70, 105, 160]), 'magic', { tag: 'overclock' });
    }
  },
  cast(b, u) {
    const ts = clusterTargets(b, u, 3, 1);
    const dmg = mag(u, [120, 180, 280]);
    ts.forEach((t, i) => {
      b.schedule(i * 5, () => {
        if (!u.alive) return;
        const x = t.x, z = t.z;
        b.projectile(u, null, 'barrageBomb', 8, (b) => {
          b.fx('bombBlast', { u, x, z, data: { r: 1, big: i === 2 ? 1 : 0 } });
          for (const e of b.enemiesNear(u, { x, z }, 1)) {
            b.damage(u, e, dmg, 'magic');
            if (i === 2) b.status(e, 'stun', 0.75, 0, u.uid);
          }
        }, { tx: x, tz: z, y: 1.1, data: { i }, minTime: 0.45 });
      });
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    u.mem.bx = c.x;
    u.mem.bz = c.z;
    return c.uid;
  },
  special(b, u) {
    const x = u.mem.bx ?? u.x, z = u.mem.bz ?? u.z, at = { x, z };
    const dmg = mag(u, [300, 450, 700]);
    b.projectile(u, null, 'bigBomb', 6, (b) => {
      b.fx('bigBombFuse', { u, x, z, data: { fuse: 1, r: 2 } });
      b.schedule(30, () => {
        b.fx('bigBoom', { u, x, z, data: { r: 2 } });
        for (const e of b.enemiesNear(u, at, 2)) {
          b.damage(u, e, dmg, 'magic');
          const dx = e.x - x, dz = e.z - z;
          pushAlong(b, e, dx || 0.01, dz, 1.3, 0.4);
          b.status(e, 'knockup', 0.5, 0, u.uid);
        }
      });
    }, { tx: x, tz: z, y: 1.2, minTime: 0.6 });
  },
};

// ---------------------------------------------------------------- Kira
const kira: Kit = {
  attackVariant: (b, u) => u.attacks % 3,
  init(b, u) {
    u.onAttack.push((b, self) => {
      const n = Math.min(8, (self.mem.flow ?? 0) + 1);
      if (n === self.mem.flow) return;
      self.mem.flow = n;
      b.buff(self, { stat: 'as', mul: 1 + 0.06 * n, dur: -1, key: 'flow' });
      if (n === 8) b.fx('kiraFlowMax', { u: self });
    });
  },
  cast(b, u) {
    b.fx('cycloneKick', { u, x: u.x, z: u.z, data: { r: 1 } });
    const dmg = mag(u, [150, 225, 350]) + u.stat('ad') * 0.6;
    for (const e of b.enemiesNear(u, u, 1)) {
      b.damage(u, e, dmg, 'phys');
      pushAlong(b, e, e.x - u.x || 0.01, e.z - u.z, 0.9, 0.3);
    }
    b.shieldUnit(u, mag(u, [120, 180, 280]), 4, u, 'cyclone');
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 1.5);
    u.mem.tx = c.x;
    u.mem.tz = c.z;
    return c.uid;
  },
  special(b, u) {
    const at = { x: u.mem.tx ?? u.x, z: u.mem.tz ?? u.z };
    b.fx('eyeOfStorm', { u, x: at.x, z: at.z, data: { dur: 3, r: 2 } });
    const dmg = mag(u, [60, 90, 140]);
    repeat(b, 6, 0.5, () => {
      for (const e of b.enemiesNear(u, at, 2.5)) {
        pullToward(b, e, at, 0.35, 0.7, 0.3);
        b.damage(u, e, dmg, 'magic', { tag: 'storm' });
      }
    });
    b.schedule(90, () => {
      b.fx('stormRelease', { u, x: at.x, z: at.z, data: { r: 2 } });
      for (const e of b.enemiesNear(u, at, 2)) b.status(e, 'knockup', 1, 0, u.uid);
    });
  },
};

// ---------------------------------------------------------------- Morwen
const morwen: Kit = {
  projectile: 'raven',
  init(b, u) {
    u.mem.scan = 0;
    u.onTick.push((b, self) => {
      const from = self.mem.scan;
      self.mem.scan = b.tick;
      for (const e of b.units) {
        if (e.team === self.team || e.alive || e.deadAt <= from || e.deadAt > b.tick) continue;
        if (b.dist(self, e) > 3.3) continue;
        b.heal(self, self.maxHp * 0.1, self);
        self.mana = Math.min(self.stat('mana'), self.mana + 20);
        b.fx('graveHarvest', { u: self, x: e.x, z: e.z });
      }
    });
  },
  cast(b, u) {
    const ts = b.enemies(u).sort((a, c) => c.stat('ad') * c.stat('as') - a.stat('ad') * a.stat('as') || a.uid - c.uid).slice(0, 2);
    const per = mag(u, [200, 300, 450]) / 6;
    for (const t of ts) {
      b.fx('witherHex', { u, target: t, data: { dur: 3 } });
      b.buff(t, { stat: 'amp', mul: 0.7, dur: 3, key: 'wither' });
      repeat(b, 6, 0.5, () => { if (t.alive) b.damage(u, t, per, 'magic', { tag: 'wither' }); });
    }
  },
  special(b, u) {
    b.fx('nightOfRavens', { u, data: { dur: 1.4 } });
    const dmg = mag(u, [250, 375, 600]);
    const foes = b.enemies(u).slice().sort((a, c) => a.x - c.x || a.uid - c.uid);
    let total = 0;
    foes.forEach((e, i) => {
      b.schedule(8 + Math.min(24, i * 2), () => {
        if (!e.alive) return;
        b.fx('ravenStrike', { u, target: e });
        total += b.damage(u, e, dmg, 'magic', { tag: 'ravens' });
        b.status(e, 'silence', 1.5, 0, u.uid);
      });
    });
    b.schedule(36, () => {
      const al = b.allies(u);
      for (const a of al) {
        b.heal(a, (total * 0.3) / Math.max(1, al.length), u);
        b.fx('ravenMend', { u, target: a });
      }
    });
  },
};

// ---------------------------------------------------------------- Brakka
const brakka: Kit = {
  attackVariant: (b, u) => u.attacks % 2,
  init(b, u) {
    const rage = (b: Battle, self: Unit) => {
      const k = Math.round((1 - self.hp / self.maxHp) * 10) / 10;
      if (k === self.mem.rage) return;
      self.mem.rage = k;
      b.buff(self, { stat: 'ad', mul: 1 + 0.5 * k, dur: -1, key: 'rage' });
    };
    u.onDamaged.push((b, self) => rage(b, self));
    u.onHealed.push((b, self) => rage(b, self));
  },
  attackHit(b, u, t) {
    const d = b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    for (const e of b.enemiesNear(u, t, 1)) if (e !== t) b.damage(u, e, d * 0.5, 'phys', { tag: 'x:cleave' });
  },
  castTarget: (b, u) => (b.farthestEnemy(u, 3) ?? b.pickTarget(u))?.uid ?? -1,
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const ax = u.x, az = u.z;
    const c = spotBeside(b, t, u, false, u.rad, u);
    b.moveTo(u, c.x, c.z, 'dash', 0.3);
    b.face(u, t.x, t.z);
    const hits = enemiesOnSegment(b, u, ax, az, u.x, u.z, 0.8).filter((e) => e !== t);
    b.fx('goreCharge', { u, target: t, x: ax, z: az, data: { tx: u.x, tz: u.z } });
    const dmg = mag(u, [250, 375, 600]) + u.stat('ad');
    b.schedule(7, () => {
      for (const e of hits) b.status(e, 'knockup', 0.5, 0, u.uid);
      if (!t.alive) return;
      b.fx('goreHit', { u, target: t });
      b.damage(u, t, dmg, 'phys');
      b.status(t, 'stun', 1.25, 0, u.uid);
    });
  },
  specialTarget(b, u) {
    const c = b.bestCluster(u, 2);
    u.mem.lx = c.x;
    u.mem.lz = c.z;
    return c.uid;
  },
  specialStart(b, u, a) {
    const c = spotBeside(b, { x: u.mem.lx ?? u.x, z: u.mem.lz ?? u.z }, u, false, u.rad, u);
    b.moveTo(u, c.x, c.z, 'leap', (a.impact - a.start) / SEC, 3);
  },
  special(b, u) {
    const at = { x: u.x, z: u.z };
    b.fx('earthshaker', { u, x: at.x, z: at.z, data: { r: 2 } });
    const dmg = mag(u, [400, 600, 1000]) + u.stat('ad') * 1.5;
    for (const e of b.enemiesNear(u, at, 2)) {
      b.damage(u, e, dmg, 'phys');
      b.status(e, 'stun', 1.5, 0, u.uid);
    }
    b.buff(u, { stat: 'dr', add: 0.4, dur: 4, key: 'earthshaker' });
  },
};

// ---------------------------------------------------------------- Nyra
const nyra: Kit = {
  projectile: 'sunlance',
  init(b, u) {
    u.mem.aegisT = 6;
    u.onTick.push((b, self) => {
      if (b.tick < self.mem.aegisT) return;
      self.mem.aegisT = b.tick + 8 * SEC;
      const amt = mag(self, [150, 225, 600]);
      b.shieldUnit(self, amt, 6, self, 'aegis');
      b.fx('aegisWings', { u: self, target: self });
      const a = b.lowestAlly(self, self);
      if (a) {
        b.shieldUnit(a, amt, 6, self, 'aegis');
        b.fx('aegisWings', { u: self, target: a });
      }
    });
  },
  attackHit(b, u, t) {
    const d = b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    const dx = t.x - u.x, dz = t.z - u.z, l = Math.hypot(dx, dz) || 1;
    const behind = enemiesOnSegment(b, u, t.x, t.z, t.x + (dx / l) * 1.6, t.z + (dz / l) * 1.6, 0.6).filter((e) => e !== t)[0];
    if (behind) {
      b.fx('lancePierce', { u: t, target: behind });
      b.damage(u, behind, d * 0.5, 'phys', { tag: 'x:pierce' });
    }
  },
  castTarget(b, u) {
    // aim down the line that skewers the most enemies
    let best: Unit | null = null, bn = -1;
    for (const e of b.enemies(u)) {
      if (b.dist(u, e) > 5) continue;
      const dx = e.x - u.x, dz = e.z - u.z, l = Math.hypot(dx, dz) || 1;
      const n = enemiesOnSegment(b, u, u.x, u.z, u.x + (dx / l) * 6, u.z + (dz / l) * 6, 0.6).length;
      if (n > bn) { bn = n; best = e; }
    }
    return (best ?? b.pickTarget(u))?.uid ?? -1;
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target);
    if (!t) return;
    const dx = t.x - u.x, dz = t.z - u.z, l = Math.hypot(dx, dz) || 1;
    const ex = u.x + (dx / l) * 6, ez = u.z + (dz / l) * 6;
    b.fx('judgementSpear', { u, x: u.x, z: u.z, data: { tx: ex, tz: ez } });
    const dmg = mag(u, [300, 450, 1200]);
    const hits = enemiesOnSegment(b, u, u.x, u.z, ex, ez, 0.65);
    hits.sort((p, q) => b.wd(u, p) - b.wd(u, q));
    hits.forEach((e) => {
      b.schedule(Math.round(b.wd(u, e) * 1.6), () => {
        if (!e.alive) return;
        b.damage(u, e, dmg, 'magic');
        b.status(e, 'stun', 0.5, 0, u.uid);
      });
    });
  },
  specialTarget(b, u) {
    const t = b.enemies(u).sort((a, c) => a.hp - c.hp || a.uid - c.uid)[0];
    return (t ?? b.nearestEnemy(u))?.uid ?? -1;
  },
  specialStart(b, u, a) {
    b.status(u, 'untargetable', (a.impact - a.start) / SEC, 0, u.uid);
    const t = b.byId.get(a.target);
    if (!t) return;
    u.mem.dx = t.x;
    u.mem.dz = t.z;
    const c = spotBeside(b, t, u, false, u.rad, u);
    b.moveTo(u, c.x, c.z, 'leap', (a.impact - a.start) / SEC, 4.5);
  },
  special(b, u) {
    const at = { x: u.mem.dx ?? u.x, z: u.mem.dz ?? u.z };
    b.fx('valkyrieDescent', { u, x: at.x, z: at.z, data: { r: 1.5 } });
    const dmg = mag(u, [700, 1050, 2800]);
    for (const e of b.enemiesNear(u, at, 1.5)) {
      b.damage(u, e, dmg, 'magic');
      b.status(e, 'knockup', 0.75, 0, u.uid);
    }
    for (const a of b.alliesNear(u, u, 3)) {
      b.heal(a, a.maxHp * 0.2, u);
      b.buff(a, { stat: 'as', mul: 1.3, dur: 4, key: 'valkyrie' });
      if (a !== u) b.fx('valkyrieBlessing', { u, target: a });
    }
  },
};

export const KITS: Record<HeroId, Kit> = { garrick, valka, vex, mirelle, korrin, lirael, seren, oakheart, sol, astra, pip, kira, morwen, brakka, nyra, ...WAVE3 };
