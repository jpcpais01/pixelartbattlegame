/**
 * Lumi, Tide of Stars, jellyfish sage. Deep-sea cyan, coral pink and pearl:
 * drifting pearl bolts, Bioluminescence sends a slow glowing jelly-pulse to
 * the weakest ally, Tidal Lullaby seals a foe in a shimmering bubble, and
 * Abyssal Bloom floods the field with a luminous deep-sea wave full of tiny
 * jellies and rising bubbles.
 */
import type { HeroFx, ProjDraw } from '../api';
import type { FxOut } from '../../vfx';
import { DT } from '../../../sim/battle';
import { Kind, E, hexc, WHITE, type C3, type FxCtx, chest, pt, shape, quad, later } from './_kitA';
import { ring, h1, lerpP } from './_kitB';

const SEA: C3 = hexc('#8af0ff');
const SEA2: C3 = hexc('#2a6ab8');
const DEEP: C3 = hexc('#0a1a4a');
const CORAL: C3 = hexc('#ff8ad8');
const CORAL2: C3 = hexc('#a83a8a');
const PEARL: C3 = hexc('#fff8f0');

function bubbles(c: FxCtx, x: number, z: number, y: number, n: number, r = 0.2) {
  c.vfx.burst({ x, z, y, n, speed: [0, 0.2], up: [0.4, 1.0], life: [0.6, 1.1], size: [1, 2], colors: [PEARL, SEA, SEA2], kind: 'glow', drag: 1, radius: r, inten: 1.2, swirl: 0.6 });
}

/** a tiny jellyfish: bell + trailing tendrils, pulsing */
function jelly(out: FxOut, x: number, z: number, y: number, t: number, s: number, a: number, col: C3 = CORAL) {
  const pu = 1 + Math.sin(t * 6) * 0.15;
  quad(out, 'add', Kind.Glow, x, z, y, 14 * s, 14 * s, col, SEA2, { a: a * 0.6, p1: 1.5, inten: 0.6 });
  quad(out, 'add', Kind.Orb, x, z + 0.01, y + 0.03, 7 * s * pu, 5 * s / pu, PEARL, col, { a, inten: 1.3 });
  for (let i = -1; i <= 1; i++) quad(out, 'add', Kind.Square, x + i * 0.03 * s, z + 0.01, y - 0.08 * s - Math.sin(t * 6 + i) * 0.02, 1, Math.round(5 * s), col, SEA2, { a: a * 0.8, inten: 1.2 });
}

const pearlBolt: ProjDraw = {
  arc: 0.2,
  fly(c, p, dt, out) {
    const w = Math.sin(c.time * 14 + p.id) * 0.04;
    quad(out, 'add', Kind.Glow, p.x, p.z + 0.02, p.y + w, 16, 16, SEA, SEA2, { p1: 1.5, inten: 0.7 });
    quad(out, 'add', Kind.Orb, p.x, p.z + 0.03, p.y + w, 6, 6, PEARL, CORAL, { inten: 1.5 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.04) { p.mem.tr = 0; c.vfx.burst({ x: p.x, z: p.z, y: p.y + w, n: 1, speed: [0, 0.1], up: [0.1, 0.4], life: [0.3, 0.5], size: [1, 1], colors: [PEARL, SEA], kind: 'glow', inten: 1.2 }); }
  },
  land(c, p) {
    shape(c, { kind: Kind.Ring, layer: 'add', x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(6, 24, E.out), p1: 1.4, p2: E.lerp(0.2, 1), col: PEARL, col2: SEA2, life: 0.22, inten: 1.3 });
    bubbles(c, p.x, p.z, p.y, 4, 0.1);
    c.sound('ice', 0.15, 1.8);
  },
};

const lullabyBubble: ProjDraw = {
  arc: 0.5,
  fly(c, p, dt, out) {
    const pu = 1 + Math.sin(c.time * 10) * 0.08;
    quad(out, 'add', Kind.Ring, p.x, p.z + 0.02, p.y, 20 * pu, 20 / pu, PEARL, SEA, { p1: 1.4, p2: 0.5, inten: 1.2 });
    quad(out, 'add', Kind.Glow, p.x, p.z + 0.01, p.y, 30, 30, SEA, CORAL2, { p1: 1.4, inten: 0.5 });
    quad(out, 'add', Kind.Square, p.x - 0.05, p.z + 0.03, p.y + 0.06, 2, 2, WHITE, WHITE, { inten: 1.8 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.05) { p.mem.tr = 0; bubbles(c, p.x, p.z, p.y, 1, 0.05); }
  },
};

const fx: HeroFx = {
  projectiles: { pearlBolt, lullabyBubble },

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    const o = pt(c, e.u, 'orb') ?? pt(c, e.u, 'tip');
    if (e.slot === 'attack') {
      if (o) shape(c, { kind: Kind.Glow, layer: 'add', x: o.x, z: o.z + 0.03, y: o.y, w: E.lerp(6, 16, E.in), col: PEARL, col2: SEA2, life: wind, inten: 0.8 });
      return;
    }
    if (e.slot === 'cast') {
      if (o) shape(c, { kind: Kind.Ring, layer: 'add', x: o.x, z: o.z + 0.03, y: o.y, w: E.lerp(40, 8, E.in), p1: 1.3, col: PEARL, col2: SEA, life: wind, inten: 1.1 });
      c.sound('spell', 0.3, 1.3);
      return;
    }
    // Abyssal Bloom: the light goes deep blue, motes rise as if underwater
    c.dir.darken(0.35, wind * 0.7, 1.6, 0.8);
    c.dir.tint([0.75, 0.95, 1.2], wind * 0.7, 1.6, 0.8);
    const p = c.pos(e.u);
    if (p) bubbles(c, p.x, p.z, 0.3, 20, 0.8);
    if (o) shape(c, { kind: Kind.Glow, layer: 'add', x: o.x, z: o.z + 0.03, y: o.y, w: E.lerp(10, 80, E.in), col: PEARL, col2: CORAL2, alpha: E.fadeOut(0.85), life: wind + 0.2, inten: 1.0 });
    c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1.5, col: SEA, r: 4, i: E.lerp(0.1, 0.7, E.in), life: wind + 0.2 });
    c.sound('holy', 0.4, 0.7);
  },

  fx: {
    biolume(c, e) {
      // a glowing jelly drifts from Lumi to the ally and dissolves into light
      const from = pt(c, e.u, 'orb') ?? chest(c, e.u);
      if (!from) return;
      const start = { ...from };
      const life = 0.55;
      let t = 0;
      c.vfx.run({
        life,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const g = chest(c, e.target);
          if (!g) return;
          const k = E.inOut(Math.min(1, t / life));
          const q = lerpP(start, g, k);
          jelly(out, q.x, q.z + 0.03, q.y + Math.sin(Math.PI * k) * 0.6, t, 1, 1);
        },
      });
      later(c, life, () => {
        const g = c.pos(e.target);
        if (!g) return;
        shape(c, { kind: Kind.Glow, layer: 'add', follow: e.target, x: 0, z: 0.04, y: 0.7, w: E.lerp(16, 44, E.out), col: CORAL, col2: SEA2, alpha: E.fadeOut(0.3), life: 0.5, inten: 0.8 });
        bubbles(c, g.x, g.z, 0.3, 5, 0.25);
        c.sound('heal', 0.18, 1.6);
      });
    },

    lullabyCast(c, e) {
      const o = pt(c, e.u, 'orb');
      if (o) bubbles(c, o.x, o.z, o.y, 6, 0.1);
      c.sound('spell', 0.35, 1.0);
    },

    lullabySeal(c, e) {
      const dur = e.data.dur ?? 1.5;
      let t = 0;
      c.vfx.run({
        life: dur + 0.25,
        update: (dt) => { t += dt; if (t < dur && h1(t * 40) < 0.2) { const g = c.pos(e.target); if (g) bubbles(c, g.x, g.z, 0.4, 1, 0.3); } },
        draw: (out) => {
          const g = c.pos(e.target);
          if (!g) return;
          const pop = t > dur ? (t - dur) / 0.25 : 0;
          const grow = E.outBack(Math.min(1, t / 0.2));
          const wob = 1 + Math.sin(t * 8) * 0.04;
          const s = 54 * grow * (1 + pop * 0.4);
          const a = 1 - pop;
          quad(out, 'add', Kind.Ring, g.x, g.z + 0.08, g.y + 0.55, s * wob, s / wob, PEARL, SEA, { a, p1: 1.6, p2: 0.35, inten: 1.1 });
          quad(out, 'add', Kind.Glow, g.x, g.z + 0.07, g.y + 0.55, s, s, SEA, CORAL2, { a: a * 0.35, p1: 1, inten: 0.4 });
          quad(out, 'add', Kind.Square, g.x - 0.2, g.z + 0.09, g.y + 0.85, 3, 3, WHITE, WHITE, { a, inten: 1.8 });
          quad(out, 'add', Kind.Square, g.x - 0.14, g.z + 0.09, g.y + 0.92, 2, 2, WHITE, WHITE, { a, inten: 1.6 });
        },
      });
      later(c, dur, () => {
        const g = c.pos(e.target);
        if (!g) return;
        ring(c, g.x, g.z, PEARL, SEA2, 60, 0.3, { thick: 0.18 });
        bubbles(c, g.x, g.z, 0.6, 10, 0.3);
        c.sound('ice', 0.3, 1.6);
      });
      c.dir.hitstop(0.04);
      c.sound('ice', 0.4, 1.1);
    },

    abyssalBloom(c, e) {
      const x = e.x, z = e.z;
      // the wave: a huge ring rolling across the whole field with a luminous body behind it
      ring(c, x, z, PEARL, SEA2, 900, 1.6, { thick: 0.08, inten: 1.6 });
      ring(c, x, z, CORAL, CORAL2, 800, 1.8, { thick: 0.05, delay: 0.1, inten: 1.2 });
      // (a soft wake, not a sheet of light: at full strength it washed the whole board white on phones)
      shape(c, { kind: Kind.Glow, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(60, 760, E.out), col: SEA, col2: DEEP, p1: 1.1, alpha: E.fadeInOut(0.08, 0.45), life: 1.5, inten: 0.26 });
      c.dir.shock(x, z, 0.6, 4, 1.4);
      // a drifting school of tiny jellies over the field
      let t = 0;
      const N = 24;
      c.vfx.run({
        life: 2.6,
        update: (dt) => {
          t += dt;
          if (h1(t * 60) < 0.5) bubbles(c, -4 + h1(t * 13) * 8, -4.5 + h1(t * 7) * 9, 0.1, 1, 0.1);
        },
        draw: (out) => {
          for (let i = 0; i < N; i++) {
            const bx = -4 + h1(i * 3.3) * 8, bz = -4.3 + h1(i * 5.9) * 8.6;
            const d = Math.hypot(bx - x, bz - z) * 0.18;
            const k = t - d;
            if (k < 0) continue;
            const a = Math.min(1, k / 0.3) * (t > 2.0 ? Math.max(0, 1 - (t - 2.0) / 0.6) : 1);
            jelly(out, bx + Math.sin(t + i) * 0.1, bz, 0.5 + k * 0.6, t + i, 0.8 + h1(i) * 0.5, a, i % 3 ? CORAL : SEA);
          }
        },
      });
      c.vfx.light({ x, z, y: 2, col: SEA, r: 8, i: E.lerp(0.7, 0, E.in), life: 2 });
      c.sound('holy', 0.5, 0.6);
      c.sound('ice', 0.4, 0.8);
    },

    bloomMend(c, e) {
      const g = c.pos(e.target);
      if (!g) return;
      shape(c, { kind: Kind.Glow, layer: 'add', follow: e.target, x: 0, z: 0.04, y: 0.7, w: E.lerp(16, 50, E.out), col: CORAL, col2: SEA2, alpha: E.fadeOut(0.3), life: 0.7, inten: 0.7 });
      bubbles(c, g.x, g.z, 0.2, 6, 0.3);
    },
  },

  hit(c, e) {
    if (e.dtype !== 'magic') return false;
    const t = chest(c, e.u);
    if (!t) return false;
    bubbles(c, t.x, t.z, t.y, 3, 0.15);
    shape(c, { kind: Kind.Sparkle, layer: 'add', x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(16, 2, E.out), col: PEARL, col2: SEA, life: 0.14, inten: 1.5 });
    return true;
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.3) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.point(uid, 'orb') ?? c.point(uid, 'head');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.08], up: [0.25, 0.5], life: [0.6, 1.0], size: [1, 1], colors: [PEARL, SEA, CORAL], kind: 'glow', inten: 1.3, drag: 1 });
  },
};

const glow = new Map<number, number>();

export default fx;
