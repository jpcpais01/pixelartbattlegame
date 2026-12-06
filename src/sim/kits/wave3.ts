/**
 * Kits for the third wave of heroes (Tobin, Zahra, Glim, Fenn, Akane, Wren,
 * Gorrum, Ren, Drakhar, Chronia). Same rules as index.ts: every magnitude is
 * computed when the ability fires (so Arcanist echoes keep their reduced
 * power), no trigonometry in the sim (rotations use fixed constants), and the
 * visual choreography is driven by the fx names emitted here.
 */
import type { Battle, Kit, Unit } from '../battle';
import { ap, mag, spotBeside, enemiesOnSegment, pullToward, pushAlong, repeat } from './util';
import { clampArena, HEX_W, type P } from '../hex';

const SEC = 30;

/** unit direction from a to b (falls back to the unit's facing) */
function dirTo(u: Unit, a: P, t: P): [number, number] {
  const dx = t.x - a.x, dz = t.z - a.z, l = Math.sqrt(dx * dx + dz * dz);
  if (l < 1e-4) return [u.fx || 0, u.fz || -1];
  return [dx / l, dz / l];
}
/** rotate a direction by a fixed (cos, sin) pair */
const rot = (d: [number, number], c: number, s: number): [number, number] => [d[0] * c - d[1] * s, d[0] * s + d[1] * c];

/** threat score: who hurts the most (used by "strongest enemy" picks) */
const threat = (e: Unit) => e.stat('ad') * e.stat('as') * (1 + e.stat('crit')) + e.stat('ap') * 0.6 + e.star * 40;

/** remember the best cluster for a targeted special and return its anchor unit */
function clusterAnchor(b: Battle, u: Unit, r: number, maxRange = 99) {
  const c = b.bestCluster(u, r, maxRange);
  u.mem.sx = c.x;
  u.mem.sz = c.z;
  return c.uid >= 0 ? c.uid : b.nearestEnemy(u)?.uid ?? -1;
}

// ---------------------------------------------------------------- Tobin (tide turtle)
const tobin: Kit = {
  init(b, u) {
    u.onDamaged.push((b, self, src) => {
      if (!src || src === self || !self.alive) return;
      self.mem.shellN = (self.mem.shellN ?? 0) + 1;
      if (self.mem.shellN % 6) return;
      b.heal(self, mag(self, [60, 90, 140]), self);
      b.buff(self, { stat: 'armor', add: 20, dur: 3, key: 'shellUp' });
      b.fx('tobinShell', { u: self });
    });
  },
  cast(b, u) {
    b.fx('springShell', { u, x: u.x, z: u.z, data: { r: 1 } });
    const dmg = mag(u, [130, 195, 300]);
    for (const e of b.enemiesNear(u, u, 1)) {
      b.damage(u, e, dmg, 'magic');
      pushAlong(b, e, e.x - u.x || 0.01, e.z - u.z, 0.9, 0.3);
    }
    const sh = mag(u, [100, 150, 230]);
    for (const a of b.alliesNear(u, u, 2)) {
      b.shieldUnit(a, sh, 4, u, 'spring');
      if (a !== u) b.fx('springBubble', { u, target: a });
    }
  },
  special(b, u) {
    const at = { x: u.x, z: u.z };
    b.fx('tidepool', { u, x: at.x, z: at.z, data: { dur: 4, r: 2 } });
    repeat(b, 8, 0.5, () => {
      for (const a of b.alliesNear(u, at, 2)) b.heal(a, a.maxHp * 0.025, u);
      for (const e of b.enemiesNear(u, at, 2)) b.status(e, 'chill', 0.6, 0, u.uid);
    });
  },
};

// ---------------------------------------------------------------- Zahra (sand javelineer)
const zahra: Kit = {
  projectile: (b, u, v) => (v === 1 ? 'javelinTwin' : 'javelin'),
  attackVariant: (b, u) => ((u.attacks + 1) % 3 === 0 ? 1 : 0),
  attackHit(b, u, t) {
    const d = b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.attacks % 3 !== 0) return;
    const other = b.enemies(u).filter((e) => e !== t && b.wd(e, t) <= HEX_W * 2.2).sort((p, q) => b.wd(p, t) - b.wd(q, t) || p.uid - q.uid)[0];
    if (!other) return;
    const dmg = Math.max(d, u.stat('ad') * 0.5) * 0.7;
    b.projectile(u, other, 'javelin', 13, (b, tg) => { if (tg) b.damage(u, tg, dmg, 'phys', { tag: 'twin' }); }, { y: 1 });
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const d0 = dirTo(u, u, t);
    // 0.94/0.34 = 20 degrees either side
    const dirs = [rot(d0, 0.94, -0.342), d0, rot(d0, 0.94, 0.342)];
    const dmg = mag(u, [110, 165, 250]) + u.stat('ad') * 0.5;
    const hit = new Set<Unit>();
    dirs.forEach((d, i) => {
      const L = 5.5;
      const e = clampArena({ x: u.x + d[0] * L, z: u.z + d[1] * L });
      b.fx('sandJavelin', { u, x: u.x, z: u.z, data: { tx: e.x, tz: e.z, i } });
      for (const v of enemiesOnSegment(b, u, u.x, u.z, e.x, e.z, 0.55)) {
        if (hit.has(v)) continue;
        hit.add(v);
        b.schedule(2 + Math.round(b.wd(u, v) * 2.2), () => {
          if (!v.alive) return;
          b.damage(u, v, dmg, 'phys', { canCrit: true });
          b.status(v, 'chill', 2, 0, u.uid);
        });
      }
    });
  },
  specialTarget: (b, u) => clusterAnchor(b, u, 2),
  special(b, u) {
    const at = { x: u.mem.sx ?? u.x, z: u.mem.sz ?? u.z };
    b.fx('duneCollapse', { u, x: at.x, z: at.z, data: { r: 2, dur: 1.5 } });
    for (const e of b.enemiesNear(u, at, 2.5)) {
      pullToward(b, e, at, 0.5, 1.4, 0.45);
      b.status(e, 'root', 1.5, 0, u.uid);
    }
    const dmg = mag(u, [260, 390, 600]);
    b.schedule(45, () => {
      b.fx('duneBurst', { u, x: at.x, z: at.z, data: { r: 2 } });
      for (const e of b.enemiesNear(u, at, 2)) {
        b.damage(u, e, dmg, 'magic');
        b.status(e, 'knockup', 0.5, 0, u.uid);
      }
    });
  },
};

// ---------------------------------------------------------------- Glim (crystal golem)
const glim: Kit = {
  init(b, u) {
    u.onCast.push((b, self) => {
      b.shieldUnit(self, mag(self, [120, 180, 280]), 4, self, 'prism');
      b.fx('glimFacets', { u: self });
    });
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const d = dirTo(u, u, t);
    const tx = t.x, tz = t.z;
    // the lance splits at the target into three rays (0.87/0.5 = 30 degrees)
    const rays = [rot(d, 0.866, -0.5), d, rot(d, 0.866, 0.5)].map((r) => clampArena({ x: tx + r[0] * 2.8, z: tz + r[1] * 2.8 }));
    b.fx('prismLance', { u, x: u.x, z: u.z, data: { tx, tz, ax: rays[0].x, az: rays[0].z, bx: rays[1].x, bz: rays[1].z, cx: rays[2].x, cz: rays[2].z } });
    const dmg = mag(u, [160, 240, 370]);
    const hit = new Set<Unit>(enemiesOnSegment(b, u, u.x, u.z, tx, tz, 0.55));
    hit.add(t);
    for (const r of rays) for (const e of enemiesOnSegment(b, u, tx, tz, r.x, r.z, 0.5)) hit.add(e);
    for (const e of hit) b.schedule(3 + Math.round(b.wd(u, e) * 1.2), () => { if (e.alive) b.damage(u, e, dmg, 'magic'); });
  },
  special(b, u) {
    const ts = b.enemies(u).sort((p, q) => threat(q) - threat(p) || p.uid - q.uid).slice(0, 2);
    const dmg = mag(u, [250, 375, 580]);
    for (const t of ts) {
      b.status(t, 'freeze', 2, 0, u.uid);
      b.fx('crystalPrison', { u, target: t, data: { dur: 2 } });
      const x = t.x, z = t.z;
      b.schedule(60, () => {
        const at = t.alive ? { x: t.x, z: t.z } : { x, z };
        b.fx('crystalShatter', { u, x: at.x, z: at.z, data: { r: 1 } });
        for (const e of b.enemiesNear(u, at, 1)) b.damage(u, e, dmg, 'magic');
      });
    }
  },
};

// ---------------------------------------------------------------- Fenn (venom alchemist)
const fenn: Kit = {
  projectile: 'venomDart',
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    b.status(t, 'poison', 3, mag(u, [20, 30, 45]), u.uid);
  },
  castTarget: (b, u) => clusterAnchor(b, u, 1),
  cast(b, u, a) {
    const t = b.byId.get(a.target);
    const at = t ? { x: t.x, z: t.z } : { x: u.mem.sx ?? u.x, z: u.mem.sz ?? u.z };
    const dmg = mag(u, [140, 210, 320]), dot = mag(u, [40, 60, 90]);
    b.projectile(u, null, 'plagueFlask', 9, (b) => {
      b.fx('plagueFlask', { u, x: at.x, z: at.z, data: { r: 1, dur: 3 } });
      for (const e of b.enemiesNear(u, at, 1)) b.damage(u, e, dmg, 'magic');
      repeat(b, 6, 0.5, () => {
        for (const e of b.enemiesNear(u, at, 1.2)) {
          b.status(e, 'poison', 1, dot, u.uid);
          b.status(e, 'grievous', 1, 0, u.uid);
        }
      });
    }, { tx: at.x, tz: at.z, y: 1.1, minTime: 0.4 });
  },
  specialTarget: (b, u) => clusterAnchor(b, u, 2.5),
  special(b, u) {
    const at = { x: u.mem.sx ?? u.x, z: u.mem.sz ?? u.z };
    const dot = mag(u, [100, 150, 230]);
    b.projectile(u, null, 'miasmaSeed', 8, (b) => {
      b.fx('miasmaBloom', { u, x: at.x, z: at.z, data: { r: 2.5, dur: 4 } });
      repeat(b, 8, 0.5, () => {
        for (const e of b.enemiesNear(u, at, 2.5)) {
          b.status(e, 'poison', 1, dot, u.uid);
          b.status(e, 'chill', 0.6, 0, u.uid);
        }
      });
    }, { tx: at.x, tz: at.z, y: 1.2, minTime: 0.5 });
  },
};

// ---------------------------------------------------------------- Akane (ink blade)
const akane: Kit = {
  attackVariant: (b, u) => u.attacks % 3,
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    const k = 'ink' + u.uid;
    const n = (t.mem[k] ?? 0) + 1;
    if (n < 3) {
      t.mem[k] = n;
      b.fx('inkRune', { u, target: t, data: { n } });
      return;
    }
    t.mem[k] = 0;
    const dmg = mag(u, [150, 225, 340]);
    b.fx('inkDetonate', { u, target: t });
    b.schedule(5, () => { if (t.alive) b.damage(u, t, dmg, 'magic', { tag: 'ink' }); });
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const d = dirTo(u, u, t);
    const L = Math.max(HEX_W * 3, b.wd(u, t) + 1.2);
    const ax = u.x, az = u.z;
    const end = b.freeSpotNear(clampArena({ x: ax + d[0] * L, z: az + d[1] * L }), u.rad, u);
    b.moveTo(u, end.x, end.z, 'dash', 0.2);
    b.face(u, ax + d[0] * 9, az + d[1] * 9);
    b.fx('crescentScript', { u, x: ax, z: az, data: { tx: end.x, tz: end.z } });
    const hits = enemiesOnSegment(b, u, ax, az, end.x, end.z, 0.7);
    if (!hits.includes(t) && t.alive) hits.push(t);
    const dmg = mag(u, [220, 330, 500]) + u.stat('ad') * 0.7;
    b.schedule(7, () => { for (const e of hits) if (e.alive) b.damage(u, e, dmg, 'phys', { canCrit: true }); });
  },
  specialTarget(b, u) {
    return b.enemies(u).sort((p, q) => p.hp - q.hp || p.uid - q.uid)[0]?.uid ?? -1;
  },
  special(b, u) {
    const ts = b.enemies(u).sort((p, q) => p.hp - q.hp || p.uid - q.uid).slice(0, 4);
    if (!ts.length) return;
    const dmg = mag(u, [240, 360, 560]) + u.stat('ad') * 0.8;
    const gap = 8;
    b.status(u, 'untargetable', (ts.length * gap + 6) / SEC, 0, u.uid);
    b.fx('finalCalligraphy', { u, data: { n: ts.length, gap } });
    ts.forEach((t, i) => {
      b.schedule(i * gap, () => {
        if (!u.alive || !t.alive) return;
        const ox = u.x, oz = u.z;
        const c = spotBeside(b, t, u, true, u.rad, u);
        b.moveTo(u, c.x, c.z, 'blink', 0.08);
        b.face(u, t.x, t.z);
        b.fx('calligraphyCut', { u, target: t, x: ox, z: oz, data: { i } });
        b.damage(u, t, dmg, 'phys', { canCrit: true });
      });
    });
    b.schedule(ts.length * gap + 2, () => { if (u.alive) b.fx('calligraphySeal', { u, x: u.x, z: u.z }); });
  },
};

// ---------------------------------------------------------------- Wren (bard archer)
const wren: Kit = {
  projectile: (b, u, v) => (v === 1 ? 'songArrowBig' : 'songArrow'),
  attackVariant: (b, u) => ((u.attacks + 1) % 4 === 0 ? 1 : 0),
  attackHit(b, u, t) {
    b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    if (u.attacks % 4 !== 0) return;
    b.fx('wrenTempo', { u, data: { r: 2 } });
    for (const a of b.alliesNear(u, u, 2)) b.buff(a, { stat: 'as', mul: 1.15, dur: 3, key: 'tempo' });
  },
  castTarget: (b, u) => (b.lowestAlly(u) ?? u).uid,
  cast(b, u) {
    const ts = b.allies(u).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp || p.uid - q.uid).slice(0, 2);
    const heal = mag(u, [230, 345, 520]), sh = mag(u, [90, 135, 200]);
    b.fx('wrenSong', { u });
    ts.forEach((t, i) => {
      b.schedule(3 + i * 4, () => {
        if (!t.alive) return;
        b.fx('wrenMend', { u, target: t });
        b.heal(t, heal, u);
        b.shieldUnit(t, sh, 3, u, 'mend');
      });
    });
  },
  special(b, u) {
    b.fx('crescendo', { u, x: u.x, z: u.z, data: { r: 4 } });
    const dmg = mag(u, [300, 450, 680]);
    for (const e of b.enemiesNear(u, u, 4)) {
      b.schedule(2 + Math.round(b.wd(u, e) * 1.5), () => {
        if (!e.alive) return;
        b.damage(u, e, dmg, 'magic');
        b.status(e, 'stun', 0.75, 0, u.uid);
      });
    }
    for (const a of b.allies(u)) b.buff(a, { stat: 'as', mul: 1.25, dur: 4, key: 'crescendo' });
  },
};

// ---------------------------------------------------------------- Gorrum (steam siege)
const gorrum: Kit = {
  projectile: 'steamShell',
  init(b, u) {
    u.onAttack.push((b, self) => {
      const n = Math.min(12, (self.mem.plate ?? 0) + 1);
      if (n === self.mem.plate) return;
      self.mem.plate = n;
      b.buff(self, { stat: 'armor', add: 4 * n, dur: -1, key: 'plateA' });
      b.buff(self, { stat: 'mr', add: 4 * n, dur: -1, key: 'plateM' });
      if (n % 4 === 0) b.fx('gorrumPlate', { u: self, data: { n } });
    });
  },
  attackHit(b, u, t) {
    const d = b.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    const near = b.enemies(u).filter((e) => e !== t && b.wd(e, t) <= HEX_W * 1.1).sort((p, q) => b.wd(p, t) - b.wd(q, t) || p.uid - q.uid)[0];
    b.fx('shellBurst', { u, x: t.x, z: t.z });
    if (near) b.damage(u, near, d * 0.4, 'phys', { tag: 'x:splash' });
  },
  castTarget: (b, u) => (b.farthestEnemy(u) ?? b.pickTarget(u))?.uid ?? -1,
  cast(b, u) {
    const ts = b.enemies(u).sort((p, q) => b.wd(u, q) - b.wd(u, p) || p.uid - q.uid).slice(0, 3);
    while (ts.length && ts.length < 3) ts.push(ts[ts.length - 1]);
    const dmg = mag(u, [180, 270, 420]);
    b.fx('mortarLaunch', { u });
    ts.forEach((t, i) => {
      b.schedule(i * 5, () => {
        if (!u.alive) return;
        const x = t.x, z = t.z;
        b.projectile(u, null, 'mortar', 7, (b) => {
          b.fx('mortarBlast', { u, x, z, data: { r: 1 } });
          for (const e of b.enemiesNear(u, { x, z }, 1)) b.damage(u, e, dmg, 'magic');
        }, { tx: x, tz: z, y: 1.6, minTime: 0.7 });
      });
    });
  },
  specialTarget(b, u) {
    let best: Unit | null = null, bn = -1;
    for (const e of b.enemies(u)) {
      const d = dirTo(u, u, e);
      const n = enemiesOnSegment(b, u, u.x, u.z, u.x + d[0] * 8, u.z + d[1] * 8, 0.7).length;
      if (n > bn || (n === bn && best && b.wd(u, e) < b.wd(u, best))) { bn = n; best = e; }
    }
    return (best ?? b.pickTarget(u))?.uid ?? -1;
  },
  special(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const d = dirTo(u, u, t);
    const e = clampArena({ x: u.x + d[0] * 8, z: u.z + d[1] * 8 });
    b.fx('siegeCannon', { u, x: u.x, z: u.z, data: { tx: e.x, tz: e.z } });
    pushAlong(b, u, -d[0], -d[1], 0.45, 0.2);
    const dmg = mag(u, [450, 675, 1050]) + u.stat('ad') * 1.5;
    for (const v of enemiesOnSegment(b, u, u.x, u.z, e.x, e.z, 0.7)) {
      b.schedule(1 + Math.round(b.wd(u, v) * 0.8), () => {
        if (!v.alive) return;
        b.damage(u, v, dmg, 'phys');
        pushAlong(b, v, d[0], d[1], 1.2, 0.3);
        b.status(v, 'knockup', 0.4, 0, u.uid);
      });
    }
  },
};

// ---------------------------------------------------------------- Ren (spirit ronin)
const ren: Kit = {
  attackVariant: (b, u) => u.attacks % 2,
  init(b, u) {
    u.beforeDeath.push((b, self) => {
      if (self.mem.spirited) return false;
      self.mem.spirited = 1;
      self.mem.spirit = 1;
      self.hp = 1;
      self.shields = [];
      b.status(self, 'untargetable', 2.5, 0, self.uid);
      b.fx('renSpirit', { u: self, data: { dur: 2.5 } });
      const frac = self.v([0.2, 0.25, 0.35]);
      b.schedule(75, () => {
        self.mem.spirit = 0;
        if (!self.alive) return;
        self.statuses.delete('untargetable');
        b.heal(self, Math.max(0, self.maxHp * frac - self.hp), self);
        b.fx('renReform', { u: self });
      });
      return true;
    });
    u.onAttackHit.push((b, self, _t, dmg) => {
      if (self.mem.spirit) b.heal(self, dmg, self);
    });
  },
  cast(b, u) {
    b.fx('spiritDraw', { u, x: u.x, z: u.z, data: { r: 1.2 } });
    const dmg = mag(u, [230, 345, 540]) + u.stat('ad');
    let total = 0;
    for (const e of b.enemiesNear(u, u, 1.2)) total += b.damage(u, e, dmg, 'phys', { canCrit: true });
    if (total > 0) b.heal(u, total * 0.2, u);
  },
  special(b, u) {
    b.fx('hundredLanterns', { u, data: { dur: 1.4 } });
    for (const a of b.allies(u)) {
      b.heal(a, a.maxHp * 0.1, u);
      b.fx('lanternMend', { u, target: a });
    }
    const ts = b.enemies(u).sort((p, q) => p.hp - q.hp || p.uid - q.uid).slice(0, 3);
    const dmg = mag(u, [320, 480, 760]);
    ts.forEach((t, i) => {
      b.schedule(12 + i * 6, () => {
        if (!t.alive) return;
        b.fx('lanternCut', { u, target: t, data: { i } });
        b.damage(u, t, dmg, 'magic');
      });
    });
  },
};

// ---------------------------------------------------------------- Drakhar (magma dragon knight)
const drakhar: Kit = {
  attackVariant: (b, u) => u.attacks % 2,
  init(b, u) {
    u.onDamaged.push((b, self, src, _amt, dtype) => {
      if (!src || !src.alive || !src.melee || dtype === 'magic' || dtype === 'true' || b.wd(src, self) > 1.8) return;
      const k = 'scorch' + src.uid;
      if ((self.mem[k] ?? -99) > b.tick) return;
      self.mem[k] = b.tick + 10;
      b.damage(self, src, mag(self, [25, 40, 120]), 'magic', { tag: 'scorch' });
    });
    u.onTick.push((b, self) => { if (self.has('burn')) self.statuses.delete('burn'); });
  },
  cast(b, u) {
    const at = { x: u.x, z: u.z };
    b.fx('magmaCleave', { u, x: at.x, z: at.z, data: { r: 1.5, dur: 3 } });
    const dmg = mag(u, [300, 450, 1400]) + u.stat('ad') * 1.2, burn = mag(u, [60, 90, 280]);
    for (const e of b.enemiesNear(u, at, 1.5)) b.damage(u, e, dmg, 'phys', { canCrit: true });
    repeat(b, 6, 0.5, () => { for (const e of b.enemiesNear(u, at, 1.5)) b.status(e, 'burn', 1, burn, u.uid); });
  },
  specialTarget: (b, u) => clusterAnchor(b, u, 2),
  specialStart(b, u, a) {
    const c = spotBeside(b, { x: u.mem.sx ?? u.x, z: u.mem.sz ?? u.z }, u, false, u.rad, u);
    b.moveTo(u, c.x, c.z, 'leap', (a.impact - a.start) / SEC, 4);
  },
  special(b, u) {
    const at = { x: u.x, z: u.z };
    b.fx('dragonfall', { u, x: at.x, z: at.z, data: { r: 2 } });
    const dmg = mag(u, [600, 900, 2700]);
    for (const e of b.enemiesNear(u, at, 2)) {
      b.damage(u, e, dmg, 'magic');
      b.status(e, 'stun', 1.25, 0, u.uid);
    }
    b.buff(u, { stat: 'dr', add: 0.4, dur: 5, key: 'dragonfall' });
  },
};

// ---------------------------------------------------------------- Chronia (time oracle)
/** HP history ring: 8 samples, one every 0.5 s, written by every Chronia for her team */
const HIST = 8;
const histSlot = (tick: number) => Math.floor(tick / 15) % HIST;
const histAgo = (u: Unit, tick: number, samples: number) => u.mem['chH' + ((histSlot(tick) - samples + HIST * 4) % HIST)];

const chronia: Kit = {
  projectile: 'timeMote',
  init(b, u) {
    u.mem.mendT = 6 * SEC;
    u.onTick.push((b, self) => {
      if (b.tick % 15 === 0 && b.flags['chS' + self.team] !== b.tick) {
        b.flags['chS' + self.team] = b.tick;
        const s = histSlot(b.tick);
        for (const a of b.units) if (a.team === self.team) a.mem['chH' + s] = a.alive ? a.hp : 0;
      }
      if (b.tick < self.mem.mendT) return;
      self.mem.mendT = b.tick + 6 * SEC;
      let best: Unit | null = null, bl = 0;
      for (const a of b.allies(self)) {
        const then = histAgo(a, b.tick, 6);
        if (then === undefined) continue;
        const lost = then - a.hp;
        if (lost > bl) { bl = lost; best = a; }
      }
      if (!best) return;
      b.heal(best, bl * 0.4 * ap(self), self);
      b.fx('chroniaMend', { u: self, target: best });
    });
  },
  castTarget(b, u) {
    return b.enemies(u).sort((p, q) => threat(q) - threat(p) || p.uid - q.uid)[0]?.uid ?? -1;
  },
  cast(b, u, a) {
    const t = b.byId.get(a.target) ?? b.pickTarget(u);
    if (!t) return;
    const dur = u.v([1.5, 2, 3]);
    b.fx('timeLock', { u, target: t, data: { dur } });
    b.damage(u, t, mag(u, [220, 330, 900]), 'magic');
    b.status(t, 'freeze', dur, 0, u.uid);
  },
  special(b, u) {
    b.fx('rewind', { u, x: u.x, z: u.z, data: { dur: 1.2 } });
    const dmg = mag(u, [300, 450, 1400]);
    for (const a of b.units) {
      if (a.team !== u.team) continue;
      if (!a.alive) {
        // allies lost in the last 3 s are pulled back through time
        if (a.deadAt >= 0 && b.tick - a.deadAt <= 3 * SEC && !a.mem.rewound) {
          a.mem.rewound = 1;
          b.revive(a, 0.3);
          b.fx('rewindAlly', { u, target: a, data: { revive: 1 } });
        }
        continue;
      }
      const then = histAgo(a, b.tick, 7);
      if (then !== undefined && then > a.hp) b.heal(a, then - a.hp, u);
      b.fx('rewindAlly', { u, target: a, data: { revive: 0 } });
    }
    for (const e of b.enemies(u)) {
      b.schedule(8, () => {
        if (!e.alive) return;
        b.damage(u, e, dmg, 'magic');
        b.status(e, 'chill', 3, 0, u.uid);
      });
    }
  },
};

export const WAVE3 = { tobin, zahra, glim, fenn, akane, wren, gorrum, ren, drakhar, chronia };
