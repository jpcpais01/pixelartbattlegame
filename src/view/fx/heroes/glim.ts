/**
 * Glim, Prismheart — Crystal.
 *  passive  Faceted Ward: each cast grows a ring of crystal facets that orbit him as a shield
 *  attack   Crystal Fist: shards spit from the impact with a prismatic glint
 *  ability  Prism Lance: his core charges, a white beam fires through the target and splits into three
 *           coloured rays
 *  special  Crystal Prison: crystals erupt around the two most dangerous foes, sealing them in ice-glass
 *           that cracks and finally shatters in a burst of rainbow shards
 */
import type { HeroFx } from '../api';
import { Kind, E, hexc, WHITE, DT, chest, pt, ring, puff, repeatFx, hexR, h1, beam, crescent, sAng, converge, type C3, type FxCtx, type P3 } from './_kitB';

const C0: C3 = hexc('#f4fbff');
const C1: C3 = hexc('#a8e8ff');
const C2: C3 = hexc('#5aa0ff');
const C3c: C3 = hexc('#2a3aa0');
const PINK: C3 = hexc('#ff9ae8');
const GOLD: C3 = hexc('#ffe48a');
const MINT: C3 = hexc('#8affc8');
const RAYS: C3[] = [PINK, C1, GOLD];

function shards(c: FxCtx, x: number, z: number, y: number, n: number, sp: [number, number] = [1.5, 3.5]) {
  c.vfx.burst({ x, z, y, n, speed: sp, up: [0.5, 2.5], life: [0.3, 0.6], size: [1, 2], colors: [C0, C1, C2, PINK], kind: 'shard', gravity: 8, inten: 1.4 });
}

const fx: HeroFx = {
  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    const core = pt(c, e.u, 'chest');
    if (e.slot === 'attack') return;
    if (e.slot === 'cast') {
      if (core) {
        c.vfx.shape({ kind: Kind.Glow, follow: e.u, x: core.x - p.x, z: 0.04, y: core.y - p.y, w: E.lerp(6, 30, E.in), col: C0, col2: C2, life: wind, inten: 0.8 });
        converge(c, core.x, core.z, core.y, 1.0, 10, wind, [C0, C1, PINK], { kind: 'spark', size: [1, 1], inten: 1.6, seed: e.t });
      }
      c.sound('charge', 0.35, 1.5);
      return;
    }
    // special: the ground under the targets glitters; Glim raises his fists
    if (core) c.vfx.shape({ kind: Kind.Sparkle, follow: e.u, x: core.x - p.x, z: 0.05, y: core.y - p.y, w: E.lerp(8, 40, E.outBack), rot: (k) => k * 3, col: C0, col2: C1, life: wind, inten: 1.5 });
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, x: 0, z: 0, y: 0.04, flat: true, w: E.lerp(20, 70, E.out), rot: (k) => k * 3, p1: 0, p2: 2, col: C1, col2: C3c, alpha: E.fadeInOut(0.2, 0.8), life: wind, inten: 0.8 });
    c.sound('charge', 0.4, 1.0);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = c.pos(e.u);
    if (!t || !s) return;
    const at = { x: t.x - (t.x - s.x) * 0.25, z: t.z + 0.02, y: t.y };
    crescent(c, at, sAng({ x: s.x, z: s.z, y: t.y }, t) - 0.3, { r: 14, span: 1.2, thick: 0.4, col: C0, col2: C2, life: 0.14 });
    shards(c, t.x, t.z, t.y, 4);
    c.sound('ice', 0.25, 1.4 + h1(e.t) * 0.3);
  },

  fx: {
    glimFacets(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * Math.PI * 2;
        c.vfx.shape({ kind: Kind.Sparkle, follow: e.u, x: (k) => Math.cos(a0 + k * 9) * 0.55, z: (k) => Math.sin(a0 + k * 9) * 0.3 + 0.02, y: (k) => 0.9 + Math.sin(a0 + k * 9) * 0.1, w: E.lerp(4, 10, E.outBack), rot: 0.78, col: i % 2 ? PINK : C0, col2: C1, alpha: E.fadeOut(0.6), life: 1.2, inten: 1.3 });
      }
      c.vfx.shape({ kind: Kind.Orb, follow: e.u, x: 0, z: 0.03, y: 0.9, w: E.lerp(30, 60, E.outBack), col: C1, col2: C3c, alpha: E.fadeInOut(0.1, 0.4), life: 0.6, inten: 0.3, depthBias: 120 });
      c.sound('shield', 0.3, 1.5);
    },

    prismLance(c, e) {
      const s = pt(c, e.u, 'chest') ?? { x: e.x, z: e.z, y: 0.9 };
      const tp: P3 = { x: e.data.tx, z: e.data.tz, y: 0.9 };
      c.dir.shake(1.6, 0.15);
      c.dir.ca(0.25, 0.15);
      beam(c, s, tp, { col: C0, col2: C1, h: E.lerp(14, 2, E.in), life: 0.32, inten: 2.0 });
      beam(c, s, tp, { col: C1, col2: C2, h: E.lerp(28, 4, E.in), life: 0.38, inten: 0.8, noise: 0.7 });
      const ends: [number, number][] = [[e.data.ax, e.data.az], [e.data.bx, e.data.bz], [e.data.cx, e.data.cz]];
      ends.forEach(([x, z], i) => {
        const q: P3 = { x, z, y: 0.7 };
        beam(c, tp, q, { col: WHITE, col2: RAYS[i], h: E.lerp(10, 1, E.in), life: 0.3, delay: 0.06, inten: 1.8 });
        c.vfx.burst({ x, z, y: 0.7, n: 5, speed: [0.8, 2], up: [0.5, 1.5], life: [0.2, 0.4], size: [1, 2], colors: [C0, RAYS[i]], kind: 'spark', inten: 1.5, delay: 0.1 });
      });
      c.vfx.shape({ kind: Kind.Sparkle, x: tp.x, z: tp.z + 0.05, y: tp.y, w: E.lerp(50, 4, E.out), rot: 0.4, col: C0, col2: C1, life: 0.25, inten: 1.8, depthBias: 220 });
      c.vfx.light({ x: tp.x, z: tp.z + 0.3, y: 0.8, col: C1, r: 2.5, i: E.lerp(0.8, 0), life: 0.35 });
      shards(c, tp.x, tp.z, tp.y, 8, [2, 4]);
      c.sound('beam', 0.5, 1.4);
      c.sound('ice', 0.3, 1.8);
    },

    crystalPrison(c, e) {
      const p = c.pos(e.target);
      if (!p) return;
      const dur = e.data.dur ?? 2;
      // crystal spikes grow around the victim in a ring
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + h1(i + p.x) * 0.4;
        const r = 0.38 + h1(i * 3) * 0.1;
        c.vfx.shape({ kind: Kind.Square, layer: 'fx', x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r * 0.6, y: 0.4, w: E.lerp(2, 10 + h1(i) * 6, E.outBack), h: E.lerp(4, 26 + h1(i * 7) * 16, E.outBack), rot: Math.cos(a) * 0.4, col: C1, col2: C3c, alpha: E.fadeInOut(0.05, 0.9), life: dur, delay: i * 0.02, inten: 1.0 });
      }
      c.vfx.shape({ kind: Kind.Orb, follow: e.target, x: 0, z: 0.04, y: 0.8, w: E.lerp(20, 62, E.outBack), h: E.lerp(30, 80, E.outBack), col: C1, col2: C2, alpha: (k) => 0.6 * E.fadeInOut(0.06, 0.92)(k), life: dur, inten: 0.22, depthBias: 150 });
      c.vfx.shape({ kind: Kind.Crack, follow: e.target, x: 0, z: 0.05, y: 0.8, w: 56, p1: 6, p2: 1, col: C0, col2: C2, inten: (k) => k * 1.4, alpha: (k) => k, life: dur, e3: p.x * 4, depthBias: 151 });
      ring(c, p.x, p.z, C0, C2, 60, 0.35, { thick: 0.2 });
      shards(c, p.x, p.z, 0.6, 6);
      c.sound('ice', 0.6, 0.8);
      repeatFx(c, dur, 0.5, (i) => { if (i) c.sound('ice', 0.15, 2 + i * 0.2); });
    },

    crystalShatter(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 1) * 60;
      c.dir.hitstop(0.04);
      c.dir.shake(2.5, 0.15);
      c.dir.flash(C0, 0.08, 0.1);
      ring(c, x, z, C0, C2, R * 1.3, 0.35, { thick: 0.18, inten: 1.3 });
      c.vfx.shape({ kind: Kind.Sparkle, x, z: z + 0.05, y: 0.8, w: E.lerp(70, 4, E.out), rot: 0.2, col: C0, col2: C1, life: 0.22, inten: 2.0, depthBias: 220 });
      c.vfx.burst({ x, z, y: 0.8, n: 26, speed: [2, 5], up: [1, 4], life: [0.4, 0.8], size: [1, 3], colors: [C0, C1, C2, PINK, GOLD, MINT], kind: 'shard', gravity: 9, inten: 1.5, radius: 0.2 });
      c.vfx.burst({ x, z, y: 0.8, n: 14, speed: [1, 3], up: [0, 2], life: [0.2, 0.4], size: [1, 1], colors: [C0, PINK, GOLD], kind: 'spark', inten: 1.7 });
      puff(c, x, z, 5, [0.8, 0.88, 0.95], [3, 6], { y: 0.6, speed: [1, 2] });
      c.vfx.light({ x, z: z + 0.3, y: 0.7, col: C1, r: 2.6, i: E.lerp(0.9, 0), life: 0.4 });
      c.sound('ice', 0.7, 0.7);
      c.sound('boom', 0.35, 1.6);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t || e.dtype !== 'magic') return false;
    shards(c, t.x, t.z, t.y, 3, [1, 2]);
    return false;
  },

  idle(c, uid, dt) {
    const acc = (glint.get(uid) ?? 0) + dt;
    if (acc < 0.6) { glint.set(uid, acc); return; }
    glint.set(uid, 0);
    const q = c.point(uid, 'chest');
    if (q) c.vfx.shape({ kind: Kind.Sparkle, x: q.x + (h1(c.time) - 0.5) * 0.4, z: q.z + 0.03, y: q.y + (h1(c.time * 3) - 0.3) * 0.5, w: E.lerp(2, 8, E.outBack), rot: 0.78, col: C0, col2: RAYS[Math.floor(h1(c.time * 7) * 3)], alpha: E.fadeOut(0.4), life: 0.35, inten: 1.4 });
  },
};

const glint = new Map<number, number>();

export default fx;
