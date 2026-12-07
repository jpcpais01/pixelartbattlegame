/**
 * Sable, the Ink Wraith. Sumi black, rose-red glow and paper white: brush
 * strokes that leave drips, Ink-Born sinks her into a spreading pool and
 * raises her behind her prey, Ink Lash whips tendrils out of the ground, and
 * Abyssal Calligraphy drains the world to paper while she writes through the
 * enemy line, then every stroke bursts.
 */
import type { HeroFx } from '../api';
import { DT } from '../../../sim/battle';
import { Kind, E, hexc, type C3, type FxCtx, type P3, chest, sang, shape, quad, later } from './_kitA';
import { ring, beam, crescent, h1, lerpP } from './_kitB';

const INK: C3 = hexc('#141220');
const INK2: C3 = hexc('#3a2a4a');
const ROSE: C3 = hexc('#ff5a7a');
const ROSE2: C3 = hexc('#8a0a2a');
const PAPER: C3 = hexc('#fff4e4');

const swing = new Map<number, number>();

function drips(c: FxCtx, x: number, z: number, y: number, n: number) {
  c.vfx.burst({ x, z, y, n, speed: [0.6, 2], up: [0.2, 1.5], life: [0.3, 0.6], size: [1, 2], colors: [INK, INK2], kind: 'square', gravity: 9, additive: false });
}

/** a painted stroke: dark brush band under a rose glowing core */
function stroke(c: FxCtx, a: P3, b: P3, life: number, delay = 0, w = 1) {
  beam(c, a, b, { col: INK, col2: INK2, h: E.lerp(16 * w, 2, E.in), life, delay, inten: 1.0, layer: 'fx', noise: 0.8, pad: 10 });
  beam(c, a, b, { col: PAPER, col2: ROSE, h: E.lerp(6 * w, 1, E.in), life: life * 0.7, delay, inten: 1.8 });
}

/** an ink pool on the ground */
function pool(c: FxCtx, x: number, z: number, size: number, life: number, delay = 0) {
  shape(c, { kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0.01, w: E.lerp(size * 0.3, size, E.outBack), col: INK, col2: INK2, alpha: E.fadeOut(0.7), life, delay, p1: 0.3 });
  shape(c, { kind: Kind.Ring, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(size * 0.3, size * 1.05, E.out), p1: 1.2, p2: 0.4, col: ROSE, col2: ROSE2, alpha: E.fadeOut(0.4), life: life * 0.6, delay, inten: 0.8 });
}

/** a tendril whipping from the ground at a unit (drawn as a bending chain of ink beads) */
function tendril(c: FxCtx, from: P3, to: number, life: number, delay = 0) {
  let t = -delay;
  c.vfx.run({
    life: life + delay,
    update: (dt) => { t += dt; },
    draw: (out) => {
      if (t < 0) return;
      const g = chest(c, to);
      if (!g) return;
      const k = t / life, reach = E.out(Math.min(1, k * 3)), fade = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
      const n = 10;
      for (let i = 0; i <= n * reach; i++) {
        const q = i / n;
        const p = lerpP(from, g, q);
        const bend = Math.sin(q * Math.PI) * 0.5 * (1 - reach * 0.6);
        const w = 4 - q * 2.5;
        quad(out, 'fx', Kind.Orb, p.x, p.z + 0.02, p.y + bend, w + 1, w + 1, INK, INK2, { a: fade, inten: 1 });
        if (i % 3 === 0) quad(out, 'add', Kind.Square, p.x, p.z + 0.03, p.y + bend, 1, 1, ROSE, ROSE, { a: fade, inten: 1.6 });
      }
    },
  });
}

const fx: HeroFx = {
  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    const p = c.pos(e.u);
    if (!p) return;
    if (e.slot === 'cast') {
      pool(c, p.x, p.z, 72, wind + 0.4);
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.1, n: 10, speed: [0.3, 0.8], up: [0.2, 0.8], life: [0.3, 0.5], size: [1, 2], colors: [INK, INK2], kind: 'square', radius: 0.5, additive: false });
      c.sound('dark', 0.35, 1.3);
      return;
    }
    // Abyssal Calligraphy: the world drains to paper
    c.dir.desat(0.75, wind * 0.6, 0.9, 0.45);
    c.dir.darken(0.12, wind * 0.6, 0.9, 0.45);
    pool(c, p.x, p.z, 60, wind + 0.3);
    c.sound('dark', 0.5, 0.8);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = chest(c, e.u);
    if (!t || !s) return;
    const n = (swing.get(e.u) ?? 0) + 1;
    swing.set(e.u, n);
    const ang = sang(s, t);
    crescent(c, { x: t.x - (t.x - s.x) * 0.2, z: t.z + 0.03, y: t.y }, ang + (n % 2 ? 0.5 : -0.5), { r: 24, span: 2, thick: 0.3, col: INK, col2: INK2, life: 0.2, layer: 'fx', mirror: n % 2 === 0 });
    crescent(c, { x: t.x - (t.x - s.x) * 0.2, z: t.z + 0.04, y: t.y }, ang + (n % 2 ? 0.5 : -0.5), { r: 20, span: 1.7, thick: 0.12, col: PAPER, col2: ROSE, life: 0.14, mirror: n % 2 === 0 });
    drips(c, t.x, t.z, t.y, 4);
    c.sound('slash', 0.32, 1.1 + (n % 3) * 0.1);
  },

  fx: {
    inkSink(c, e) {
      pool(c, e.x, e.z, 64, 1.0);
      c.dir.hitstop(0.05);
      drips(c, e.x, e.z, 0.6, 14);
      shape(c, { kind: Kind.Smoke, layer: 'fx', x: e.x, z: e.z + 0.04, y: 0.5, w: E.lerp(30, 70, E.out), col: INK, col2: INK2, alpha: E.fadeOut(0.3), life: 0.8, inten: 0.8, e3: e.t });
      c.sound('dark', 0.5, 1.2);
      c.sound('blink', 0.3, 0.8);
    },

    inkRise(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      pool(c, p.x, p.z, 56, 0.8);
      shape(c, { kind: Kind.Beam, layer: 'add', x: p.x, z: p.z + 0.02, y: 1.5, w: 90, h: E.lerp(18, 2, E.in), rot: Math.PI / 2, col: PAPER, col2: ROSE, p2: 0.6, life: 0.3, inten: 1.2 });
      drips(c, p.x, p.z, 0.8, 12);
      ring(c, p.x, p.z, ROSE, ROSE2, 70, 0.35, { thick: 0.2 });
      c.sound('blink', 0.4, 1.2);
    },

    inkLash(c, e) {
      c.dir.shake(1.5, 0.12);
      ring(c, e.x, e.z, ROSE, ROSE2, 130, 0.35, { thick: 0.15 });
      c.sound('whoosh', 0.45, 0.9);
      c.sound('slash', 0.4, 0.75);
    },

    inkTendril(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      const i = e.data.i ?? 0;
      const a = i * 1.7;
      tendril(c, { x: p.x + Math.cos(a) * 0.25, z: p.z + Math.sin(a) * 0.2, y: 0.05 }, e.target, 0.45, (i % 4) * 0.02);
      later(c, (4 + (i % 4)) / 30, () => {
        const t = chest(c, e.target);
        if (!t) return;
        drips(c, t.x, t.z, t.y, 5);
        shape(c, { kind: Kind.Sparkle, layer: 'add', x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(16, 2, E.out), col: PAPER, col2: ROSE, life: 0.14, inten: 1.5 });
      });
    },

    abyssalCalligraphy(c, e) {
      c.sound('dark', 0.4, 1.4);
    },

    calligraphyStroke(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      const a: P3 = { x: e.x, z: e.z, y: 0.8 };
      const i = e.data.i ?? 0;
      // the ink stroke from where she was to where she lands, then a slash on the foe
      stroke(c, a, { x: t.x, z: t.z, y: t.y }, 1.2, 0, 1.2);
      const ang = sang(a, t);
      crescent(c, { x: t.x, z: t.z + 0.04, y: t.y }, ang + (i % 2 ? 0.7 : -0.7), { r: 34, span: 2.3, thick: 0.3, col: INK, col2: INK2, life: 0.26, layer: 'fx', mirror: i % 2 === 1 });
      crescent(c, { x: t.x, z: t.z + 0.05, y: t.y }, ang + (i % 2 ? 0.7 : -0.7), { r: 30, span: 2, thick: 0.12, col: PAPER, col2: ROSE, life: 0.2, mirror: i % 2 === 1 });
      drips(c, t.x, t.z, t.y, 8);
      c.dir.hitstop(0.04);
      c.dir.shake(1.6, 0.1);
      c.sound('slash', 0.55, 0.85 + i * 0.07);
      c.sound('blink', 0.2, 1.4);
    },

    calligraphyBurst(c, e) {
      // her red seal stamps the air over her
      const s = chest(c, e.u);
      if (!s) return;
      let t = 0;
      c.vfx.run({
        life: 0.9,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const q = chest(c, e.u);
          if (!q) return;
          const k = t / 0.9, sc = k < 0.12 ? 2 - E.out(k / 0.12) : 1, a = k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1;
          quad(out, 'fx', Kind.Square, q.x, q.z + 0.06, q.y + 0.9, 22 * sc, 22 * sc, ROSE2, ROSE2, { a, inten: 1.1 });
          quad(out, 'add', Kind.Square, q.x, q.z + 0.07, q.y + 0.9, 14 * sc, 3, PAPER, ROSE, { a, inten: 1.4 });
          quad(out, 'add', Kind.Square, q.x, q.z + 0.07, q.y + 0.9, 3, 14 * sc, PAPER, ROSE, { a, inten: 1.4 });
        },
      });
      c.dir.hitstop(0.06);
      c.dir.flash([1, 0.6, 0.7], 0.2, 0.12);
      c.sound('boom', 0.4, 1.2);
    },

    inkBurst(c, e) {
      const t = chest(c, e.target), g = c.pos(e.target);
      if (!t || !g) return;
      shape(c, { kind: Kind.Smoke, layer: 'fx', x: t.x, z: t.z + 0.05, y: t.y, w: E.lerp(20, 60, E.out), col: INK, col2: INK2, alpha: E.fadeOut(0.3), life: 0.6, inten: 0.9, e3: e.t + e.target });
      shape(c, { kind: Kind.Glow, layer: 'add', x: t.x, z: t.z + 0.06, y: t.y, w: E.lerp(10, 40, E.out), col: PAPER, col2: ROSE, alpha: E.fadeOut(0.2), life: 0.25, inten: 1.3 });
      drips(c, t.x, t.z, t.y, 10);
      pool(c, g.x, g.z, 50, 1.2);
    },
  },

  hit(c, e) {
    if (e.dtype !== 'phys') return false;
    const t = chest(c, e.u);
    if (!t) return false;
    shape(c, { kind: Kind.Sparkle, layer: 'add', x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 24 : 12, 2, E.out), col: PAPER, col2: ROSE, life: 0.12, inten: 1.5, depthBias: 220 });
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.45 : 0.2, 1.2 + h1(e.t) * 0.2);
    return true;
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.3) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.pos(uid);
    if (q) c.vfx.burst({ x: q.x + (c.vfx.rand() - 0.5) * 0.3, z: q.z + 0.02, y: 0.1, n: 1, speed: [0, 0.05], up: [-0.2, 0], life: [0.4, 0.6], size: [1, 2], colors: [INK, INK2], kind: 'square', additive: false });
    const tip = c.point(uid, 'tip');
    if (tip && c.vfx.rand() < 0.5) c.vfx.burst({ x: tip.x, z: tip.z + 0.02, y: tip.y, n: 1, speed: [0, 0.05], up: [-0.5, -0.2], life: [0.3, 0.5], size: [1, 1], colors: [ROSE, ROSE2], kind: 'glow', inten: 1.2, gravity: 2 });
  },
};

const glow = new Map<number, number>();

export default fx;
