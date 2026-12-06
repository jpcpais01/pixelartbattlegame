/**
 * Drakhar, Magmaborn — Magma.
 *  passive  Molten Scales: melee attackers are scorched by flicks of lava from his scales
 *  attack   Magma Blade: heavy two-beat cleaves with a molten edge, embers and cooling slag
 *  ability  Magma Cleave: a full circular cleave splits the ground into a lava-filled crack ring that burns 3s
 *  special  Dragonfall: wings spread, he soars off-screen and crashes onto the biggest group as a meteor:
 *           flash, hitstop, crater of molten rock, fire columns and a roar
 */
import type { HeroFx } from '../api';
import { Kind, E, hexc, DT, chest, pt, ring, puff, repeatFx, hexR, h1, put, crescent, sAng, after, type C3, type FxCtx } from './_kitB';

const M0: C3 = hexc('#fff2c0');
const M1: C3 = hexc('#ffb02a');
const M2: C3 = hexc('#ff4a10');
const M3: C3 = hexc('#6a0a04');
const ROCK: C3 = hexc('#2a1a1c');
const ROCK2: C3 = hexc('#4a3030');
const SMOKE: C3 = [0.3, 0.26, 0.26];

function embers(c: FxCtx, x: number, z: number, y: number, n: number, sp: [number, number] = [1, 3]) {
  c.vfx.burst({ x, z, y, n, speed: sp, up: [0.5, 2.5], life: [0.3, 0.7], size: [1, 2], colors: [M0, M1, M2], kind: 'ember', gravity: 3, inten: 1.6 });
}

function lavaGround(c: FxCtx, x: number, z: number, R: number, dur: number) {
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: R * 1.15, p1: 12, p2: 1, col: M1, col2: M3, inten: (k) => 1.4 - k * 0.6, alpha: E.fadeOut(0.25), life: dur, e3: x * 5 + z, depthBias: 5 });
  c.vfx.shape({ kind: Kind.Glow, layer: 'add', flat: true, x, z, y: 0.02, w: R * 1.1, col: M2, col2: M3, p1: 1.2, alpha: (k) => 0.6 * E.fadeInOut(0.05, 0.75)(k), life: dur, inten: 0.3, depthBias: -30 });
  repeatFx(c, dur, 0.12, () => {
    const a = h1(c.time * 13) * 6.28, r = h1(c.time * 7) * R / 60 * 0.8;
    embers(c, x + Math.cos(a) * r, z + Math.sin(a) * r * 0.7, 0.05, 1, [0.1, 0.4]);
  });
}

const fx: HeroFx = {
  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    const tip = pt(c, e.u, 'tip');
    if (e.slot === 'attack') {
      if (tip) c.vfx.shape({ kind: Kind.Glow, x: tip.x, z: tip.z + 0.02, y: tip.y, w: E.lerp(4, 14, E.in), col: M1, col2: M3, life: wind, inten: 0.6 });
      return;
    }
    if (e.slot === 'cast') {
      if (tip) repeatFx(c, wind, 0.04, () => { const q = pt(c, e.u, 'tip'); if (q) embers(c, q.x, q.z, q.y, 1, [0.2, 0.6]); });
      c.vfx.shape({ kind: Kind.Glow, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(20, 100, E.in), col: M2, col2: M3, p1: 1.2, life: wind, inten: 0.5 });
      c.sound('fire', 0.3, 0.8);
      return;
    }
    // special: wing beat, rising heat; the roar
    const s = pt(c, e.u, 'snout');
    if (s) c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x: s.x, z: s.z + 0.03, y: s.y + 0.1, w: E.lerp(6, 20, E.out), h: E.lerp(8, 30, E.out), col: M1, col2: M3, alpha: E.fadeOut(0.4), life: 0.5, inten: 1.0 });
    puff(c, p.x, p.z, 10, [0.6, 0.5, 0.45], [4, 8], { speed: [1.5, 3], radius: 0.4 });
    c.dir.shake(1.5, 0.2);
    c.sound('roar', 0.6, 0.8);
    c.sound('jump', 0.4, 0.6);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = c.pos(e.u);
    if (!t || !s) return;
    const at = { x: t.x - (t.x - s.x) * 0.2, z: t.z + 0.02, y: t.y };
    const ang = sAng({ x: s.x, z: s.z, y: t.y }, t);
    crescent(c, at, ang + (e.variant ? -0.7 : 0.7), { r: 26, span: 1.9, thick: 0.35, col: M0, col2: M2, life: 0.2, mirror: e.variant === 1 });
    embers(c, t.x, t.z, t.y, 5);
    c.sound('slash', 0.35, 0.75 + h1(e.t) * 0.1);
  },

  fx: {
    magmaCleave(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 1.5) * 60;
      c.dir.hitstop(0.05);
      c.dir.shake(3, 0.2);
      c.dir.shock(x, z, 0.6, 140, 0.4);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        crescent(c, { x: x + Math.cos(a) * 0.6, z: z + Math.sin(a) * 0.45, y: 0.7 }, a + Math.PI / 2, { r: 40, span: 2.0, thick: 0.3, col: M0, col2: M2, life: 0.25, delay: i * 0.03 });
      }
      ring(c, x, z, M1, M3, R * 1.4, 0.4, { thick: 0.22, inten: 1.3 });
      lavaGround(c, x, z, R, e.data.dur ?? 3);
      embers(c, x, z, 0.5, 20, [1.5, 4]);
      c.vfx.burst({ x, z, y: 0.3, n: 10, speed: [1.5, 3], up: [2, 4], life: [0.5, 0.9], size: [1, 3], colors: [ROCK, ROCK2], kind: 'shard', gravity: 10, additive: false, radius: 0.4 });
      puff(c, x, z, 8, SMOKE, [4, 8], { speed: [1, 2.4], radius: 0.6 });
      c.vfx.light({ x, z: z + 0.5, y: 0.5, col: M2, r: R / 60 + 1.5, i: E.lerp(0.9, 0.2), life: 0.6 });
      c.sound('fire', 0.6, 0.7);
      c.sound('quake', 0.4, 1.2);
    },

    dragonfall(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 2) * 60;
      c.dir.hitstop(0.09);
      c.dir.flash(M0, 0.2, 0.2);
      c.dir.shake(7, 0.45);
      c.dir.shock(x, z, 1.3, 210, 0.6);
      c.dir.ca(0.6, 0.3);
      c.vfx.shape({ kind: Kind.Glow, x, z, y: 0.6, w: E.lerp(60, R * 1.3, E.out), col: M0, col2: M2, alpha: E.fadeOut(0.1), life: 0.22, inten: 0.6 });
      ring(c, x, z, M1, M3, R * 1.5, 0.45, { thick: 0.14, inten: 1.2 });
      ring(c, x, z, M2, M3, R * 1.1, 0.6, { thick: 0.35, inten: 1.0, delay: 0.07 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, r = 0.5 + h1(i * 3) * 0.7;
        c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.7, y: (k) => 0.4 + k * (0.8 + h1(i) * 0.6), w: E.lerp(16, 30, E.out), h: E.lerp(24, 50, E.out), col: i % 2 ? M1 : M0, col2: M3, alpha: E.fadeOut(0.3), life: 0.6 + h1(i * 7) * 0.3, delay: 0.03 + i * 0.02, inten: 1.0, e3: i * 2.1 });
      }
      c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0, w: R * 0.8, p1: 3, col: ROCK, col2: M3, alpha: E.fadeOut(0.7), life: 3.5, depthBias: 4 });
      lavaGround(c, x, z, R * 1.1, 3);
      c.vfx.burst({ x, z, y: 0.5, n: 22, speed: [2, 5], up: [3, 7], life: [0.6, 1.2], size: [1, 3], colors: [ROCK, ROCK2, M2], kind: 'shard', gravity: 12, additive: false, radius: 0.5 });
      embers(c, x, z, 0.6, 36, [2, 6]);
      puff(c, x, z, 18, SMOKE, [7, 14], { y: 0.6, speed: [1.5, 3.5], up: [0.6, 1.6], radius: 0.7, life: [0.9, 1.5] });
      after(c, 0.15, () => puff(c, x, z, 8, [0.2, 0.17, 0.17], [10, 16], { y: 1.6, speed: [0.3, 1], up: [0.6, 1.2], radius: 0.3, life: [1, 1.6] }));
      c.vfx.light({ x, z: z + 0.8, y: 0.6, col: M2, r: R / 60 + 3, i: E.lerp(1.0, 0), life: 0.8 });
      c.sound('boom', 1.0, 0.6);
      c.sound('quake', 0.7, 0.8);
      c.sound('roar', 0.4, 0.7);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return false;
    if (e.tag === 'scorch') {
      embers(c, t.x, t.z, t.y, 3, [0.5, 1.5]);
      return true;
    }
    if (e.dtype !== 'phys') return false;
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 24 : 14, 2, E.out), col: M0, col2: M1, life: 0.12, inten: 1.5, depthBias: 220 });
    embers(c, t.x, t.z, t.y, e.crit ? 6 : 3);
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.5 : 0.25, 0.8 + h1(e.t) * 0.2);
    return true;
  },

  idle(c, uid, dt, out) {
    const acc = (heat.get(uid) ?? 0) + dt;
    const q = c.point(uid, 'tip');
    if (q) put(out, 'add', Kind.Glow, q.x, q.z + 0.02, q.y, 16, 16, M1, M3, { p1: 1.6, inten: 0.35 + 0.15 * Math.sin(c.time * 4 + uid), bias: 3 });
    if (acc < 0.25) { heat.set(uid, acc); return; }
    heat.set(uid, 0);
    if (q) embers(c, q.x, q.z, q.y, 1, [0.1, 0.4]);
  },
};

const heat = new Map<number, number>();

export default fx;
