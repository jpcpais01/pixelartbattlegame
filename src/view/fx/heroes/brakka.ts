/**
 * Brakka, Stonehide — Beast.
 *  passive  Bloodrage: as his Health drops, hot breath steams from his snout and his eyes burn red
 *  attack   Cleave: a heavy, wide axe arc (alternating forehand / backhand) with a ground scrape and chips
 *  ability  Gore Charge: a dust wake and speed lines along the charge, then a horn impact: hitstop, shock
 *  special  Earthshaker: a leap that throws a shadow, then a stomp that splits the ground in radial cracks,
 *           rock slabs heave up, dust rolls outward, heavy shake
 */
import type { HeroFx } from '../api';
import {
  Kind, E, hexc, mixc, DT, chest, pt, ring, puff, hexR, h1, crescent, sAng, repeatFx, after,
  type C3, type FxCtx,
} from './_kitB';

const R0: C3 = hexc('#ffe2c0');
const R1: C3 = hexc('#ff7a4a');
const R2: C3 = hexc('#c2301a');
const R3: C3 = hexc('#4a1008');
const STEEL: C3 = hexc('#e8eef8');
const STEEL2: C3 = hexc('#7a8aa0');
const EARTH: C3 = [0.6, 0.5, 0.4];
const ROCK: C3 = hexc('#6a5a4c');
const ROCK2: C3 = hexc('#3a3028');

function chips(c: FxCtx, x: number, z: number, n: number, up = 3) {
  c.vfx.burst({ x, z, y: 0.1, n, speed: [0.8, 2.4], up: [up * 0.5, up], life: [0.4, 0.8], size: [1, 3], colors: [ROCK, ROCK2], kind: 'shard', gravity: 11, additive: false, radius: 0.15 });
}

const fx: HeroFx = {
  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      const tip = pt(c, e.u, 'tip');
      if (tip) c.vfx.shape({ kind: Kind.Glow, x: tip.x, z: tip.z + 0.02, y: tip.y, w: E.lerp(4, 12, E.in), col: STEEL, col2: STEEL2, life: wind, inten: 0.4 });
      return;
    }
    if (e.slot === 'cast') {
      // paws the ground, snorts
      const h = c.point(e.u, 'head') ?? { ...p, y: 1.6 };
      puff(c, p.x, p.z, 4, EARTH, [3, 5], { speed: [0.4, 1] });
      c.vfx.burst({ x: h.x, z: h.z + 0.03, y: h.y - 0.1, n: 6, speed: [0.4, 1.2], up: [0, 0.4], life: [0.3, 0.6], size: [2, 4], colors: [[0.9, 0.9, 0.92], [0.6, 0.6, 0.65]], kind: 'smoke', additive: false, drag: 3, delay: wind * 0.3 });
      c.sound('roar', 0.35, 1.2);
      return;
    }
    // special: roar, red aura, then he leaps (sim moves him)
    c.vfx.shape({ kind: Kind.Glow, follow: e.u, x: 0, z: 0.02, y: 1.2, w: E.lerp(20, 70, E.out), col: R1, col2: R3, alpha: E.fadeOut(0.5), life: wind, inten: 0.6 });
    ring(c, p.x, p.z, R1, R3, 80, 0.4, { thick: 0.2, inten: 1.0 });
    puff(c, p.x, p.z, 10, EARTH, [4, 7], { speed: [1.5, 2.6], radius: 0.4 });
    c.dir.shake(1.5, 0.15);
    c.sound('roar', 0.6, 0.8);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = c.pos(e.u);
    if (!t || !s) return;
    const ang = sAng({ x: s.x, z: s.z, y: t.y }, t);
    const at = { x: t.x - (t.x - s.x) * 0.3, z: t.z - (t.z - s.z) * 0.3 + 0.02, y: t.y - 0.1 };
    const back = e.variant === 1;
    crescent(c, at, ang + (back ? -0.5 : 0.5), { r: 38, span: 2.4, thick: 0.38, col: STEEL, col2: R2, life: 0.2, mirror: back, inten: 1.4 });
    crescent(c, at, ang + (back ? -0.5 : 0.5), { r: 30, span: 2.0, thick: 0.2, col: R0, col2: R1, life: 0.16, mirror: back, delay: 0.02, inten: 1.2 });
    c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: t.x, z: t.z, y: 0, w: 30, p1: 5, p2: 1, col: R1, col2: R3, inten: E.lerp(0.6, 0), alpha: E.fadeOut(0.5), life: 0.8, e3: e.t, depthBias: 5 });
    chips(c, t.x, t.z, 4, 2.4);
    puff(c, t.x, t.z, 3, EARTH, [3, 5], { speed: [0.6, 1.4] });
    c.dir.shake(1.2, 0.07);
    c.sound('slash', 0.45, 0.6 + h1(e.t) * 0.1);
  },

  fx: {
    goreCharge(c, e) {
      const ax = e.x, az = e.z, bx = e.data.tx, bz = e.data.tz;
      const n = 9;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        const x = ax + (bx - ax) * k, z = az + (bz - az) * k;
        puff(c, x, z, 2, EARTH, [3, 6], { speed: [0.3, 1], delay: k * 0.25, life: [0.4, 0.8] });
        if (i % 2 === 0) chips(c, x, z, 2, 2);
        c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: 18, p1: 3, p2: 1, col: R1, col2: R3, inten: E.lerp(0.4, 0), alpha: E.fadeOut(0.5), life: 1, delay: k * 0.25, e3: i * 3.1, depthBias: 5 });
      }
      c.dir.speedLines(0.5, 0.3, bx, bz);
      c.sound('whoosh', 0.6, 0.6);
      c.sound('roar', 0.45, 1.0);
    },

    goreHit(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      c.dir.hitstop(0.07);
      c.dir.shake(4, 0.22);
      c.dir.shock(t.x, t.z, 0.6, 140, 0.4);
      c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.05, y: t.y, w: E.lerp(44, 4, E.out), col: R0, col2: R1, life: 0.16, inten: 1.6 });
      c.vfx.shape({ kind: Kind.Glow, x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(20, 60, E.out), col: R1, col2: R3, alpha: E.fadeOut(0.2), life: 0.25, inten: 0.8 });
      ring(c, t.x, t.z, R0, R2, 70, 0.35, { thick: 0.2 });
      c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 12, speed: [1.5, 3.5], up: [0.5, 2.5], life: [0.2, 0.4], size: [1, 2], colors: [R0, R1, R2], kind: 'spark', gravity: 4, inten: 1.6 });
      chips(c, t.x, t.z, 6);
      c.sound('boom', 0.6, 1.1);
      c.sound('crit', 0.4, 0.8);
    },

    earthshaker(c, e) {
      const x = e.x, z = e.z;
      const R = hexR(e.data.r ?? 2);
      const px = R * 60;
      c.dir.hitstop(0.09);
      c.dir.shake(7, 0.45);
      c.dir.shock(x, z, 1.2, 180, 0.6);
      c.dir.flash(R0, 0.12, 0.15);
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: px * 1.3, p1: 16, p2: 1, col: R1, col2: R3, inten: (k: number) => (k < 0.1 ? 1.5 : 0.8 * (1 - k)), alpha: E.fadeOut(0.7), life: 3, e3: x * 7 + z, depthBias: 5 });
      c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0, w: px * 0.5, p1: 3, col: ROCK2, col2: ROCK, alpha: E.fadeOut(0.7), life: 3, depthBias: 4 });
      ring(c, x, z, R0, R2, px * 1.35, 0.4, { thick: 0.14, inten: 1.2 });
      ring(c, x, z, mixc(EARTH, R0, 0.3), ROCK2, px * 1.6, 0.7, { thick: 0.3, inten: 0.6, delay: 0.08 });
      // slabs of rock heave up around the stomp in a ring, then fall back
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + h1(i) * 0.3, r = R * (0.45 + h1(i * 3) * 0.4);
        const sx = x + Math.cos(a) * r, sz = z + Math.sin(a) * r * 0.85;
        c.vfx.shape({ kind: Kind.Square, layer: 'fx', x: sx, z: sz, y: (k) => 0.15 + Math.sin(Math.min(1, k * 1.4) * Math.PI) * (0.35 + h1(i * 5) * 0.3), w: 10 + h1(i * 7) * 8, h: 7 + h1(i * 9) * 6, rot: (k) => a + k * (h1(i) - 0.5) * 2, col: ROCK, col2: ROCK2, alpha: E.fadeOut(0.8), life: 0.7, delay: 0.02 * i, inten: 1.0 });
        chips(c, sx, sz, 2, 4);
      }
      puff(c, x, z, 18, EARTH, [6, 12], { speed: [2, 4], radius: 0.6, life: [0.6, 1.1], up: [0.2, 0.6] });
      c.vfx.burst({ x, z, y: 0.3, n: 18, speed: [2, 4.5], up: [3, 6], life: [0.6, 1.0], size: [1, 3], colors: [ROCK, ROCK2], kind: 'shard', gravity: 12, additive: false, radius: 0.4 });
      c.vfx.light({ x, z, y: 0.5, col: R1, r: R + 2, i: E.lerp(0.6, 0), life: 0.4 });
      after(c, 0.15, () => puff(c, x, z, 10, EARTH, [8, 14], { speed: [0.5, 1.5], radius: 1.2, life: [0.9, 1.4], up: [0.3, 0.7] }));
      c.sound('boom', 1.0, 0.55);
      c.sound('quake', 0.9, 0.8);
      // stone-skin glow on Brakka for the damage reduction
      c.vfx.shape({ kind: Kind.Ring, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: 46, p1: 1, p2: 0.5, col: R1, col2: R3, alpha: E.fadeInOut(0.1, 0.8), life: 4, inten: 0.6 });
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    if (e.dtype === 'magic') return false;
    const big = e.crit || e.amount > 250;
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(big ? 26 : 14, 2, E.out), col: R0, col2: R1, life: 0.12, inten: 1.5, depthBias: 220 });
    c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: big ? 9 : 4, speed: [1.2, 3], up: [0, 2], life: [0.15, 0.3], size: [1, 2], colors: [R0, R1, R2], kind: 'spark', gravity: 4, inten: 1.6 });
    if (e.tag === 'x:cleave') return true;
    if (big) { c.dir.hitstop(0.045); c.dir.shake(2, 0.1); c.sound('crit', 0.5, 0.8); } else c.sound('hit', 0.3, 0.8 + h1(e.t) * 0.2);
    return true;
  },

  idle(c, uid, dt) {
    const u = c.battle?.byId.get(uid);
    if (!u || u.hp > u.maxHp * 0.6) return;
    const rage = 1 - u.hp / u.maxHp;
    const acc = (steamT.get(uid) ?? 0) + dt;
    if (acc < 0.7 - rage * 0.5) { steamT.set(uid, acc); return; }
    steamT.set(uid, 0);
    const h = c.point(uid, 'snout') ?? c.point(uid, 'head');
    if (!h) return;
    const f = c.facing(uid);
    c.vfx.burst({ x: h.x + f.fx * 0.1, z: h.z + f.fz * 0.1 + 0.02, y: h.y - 0.05, n: 2, speed: [0.3, 0.7], dir: Math.atan2(f.fz, f.fx), spread: 0.5, up: [0.1, 0.3], life: [0.3, 0.5], size: [2, 3], colors: [[0.95, 0.9, 0.9], [0.6, 0.55, 0.55]], kind: 'smoke', additive: false, drag: 3 });
    if (rage > 0.6) c.vfx.burst({ x: h.x, z: h.z + 0.03, y: h.y + 0.05, n: 1, speed: [0, 0.1], up: [0.2, 0.4], life: [0.2, 0.3], size: [1, 1], colors: [R0, R1, R2], kind: 'ember', inten: 1.6 });
    void repeatFx;
  },
};

const steamT = new Map<number, number>();

export default fx;
