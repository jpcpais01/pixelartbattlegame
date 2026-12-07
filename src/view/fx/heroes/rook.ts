/**
 * Rook, the Harvest Lantern. Pumpkin orange, crow black and dusk violet:
 * embers flicked from his lantern, a crow that peels off every third shot,
 * Crow Swarm wraps the target in a wheeling cloud of crows, and Harvest Moon
 * hangs a blood-orange moon over the field from which the crows dive.
 */
import type { HeroFx, ProjDraw } from '../api';
import type { FxOut } from '../../vfx';
import { DT } from '../../../sim/battle';
import { Kind, E, hexc, type C3, type FxCtx, type P3, chest, pt, shape, quad, line } from './_kitA';
import { ring, h1, atlas, sprite } from './_kitB';

const FIRE: C3 = hexc('#ffb04a');
const FIRE2: C3 = hexc('#e0501c');
const HOT: C3 = hexc('#fff0b0');
const CROW: C3 = hexc('#1a1424');
const CROW2: C3 = hexc('#4a3a6a');
const DUSK: C3 = hexc('#5a3a8a');
const ATLAS = '/art/fx/heroesB/atlas.png', ATLAS_JSON = '/art/fx/heroesB/atlas.json';

/** a crow: dark body, two flapping wings (screen-facing), one ember eye */
export function crow(out: FxOut, x: number, z: number, y: number, t: number, dir: number, a = 1, s = 1) {
  const flap = Math.sin(t * 26);
  const fx = Math.cos(dir) >= 0 ? 1 : -1;
  const wy = flap * 0.09 * s;
  const b: P3 = { x, z, y };
  line(out, 'fx', b, { x: x - 0.13 * s, z, y: y + wy + 0.02 }, 2, CROW, { a, col2: CROW2, inten: 1 });
  line(out, 'fx', b, { x: x + 0.13 * s, z, y: y + wy + 0.02 }, 2, CROW, { a, col2: CROW2, inten: 1 });
  quad(out, 'fx', Kind.Square, x, z, y, 4 * s, 3 * s, CROW, CROW2, { a, inten: 1 });
  quad(out, 'fx', Kind.Square, x + fx * 0.06 * s, z, y + 0.03, 2, 2, CROW, CROW2, { a, inten: 1 });
  quad(out, 'add', Kind.Square, x + fx * 0.07 * s, z + 0.01, y + 0.04, 1, 1, FIRE, FIRE, { a, inten: 2 });
}

function embers(c: FxCtx, x: number, z: number, y: number, n: number, r = 0.1) {
  c.vfx.burst({ x, z, y, n, speed: [0.3, 1.2], up: [0.6, 1.6], life: [0.3, 0.6], size: [1, 2], colors: [HOT, FIRE, FIRE2], kind: 'ember', gravity: -0.5, drag: 2, radius: r, inten: 1.5 });
}

/** a crow flying a curve from a to the unit `to` (or point), calling done on arrival */
function crowFlight(c: FxCtx, from: P3, to: number, life: number, o: { lift?: number; delay?: number; scale?: number; done?: () => void } = {}) {
  let t = -(o.delay ?? 0), done = false;
  const lift = o.lift ?? 0.8;
  let last: P3 | null = null;
  c.vfx.run({
    life: life + (o.delay ?? 0),
    update: (dt) => {
      t += dt;
      if (t >= life && !done) { done = true; o.done?.(); }
    },
    draw: (out) => {
      if (t < 0) return;
      const g = chest(c, to);
      if (!g) return;
      const k = Math.min(1, t / life), e = E.inOut(k);
      const p = { x: from.x + (g.x - from.x) * e, z: from.z + (g.z - from.z) * e + 0.03, y: from.y + (g.y - from.y) * e + Math.sin(Math.PI * k) * lift };
      const dir = last ? Math.atan2(-(p.y - last.y), p.x - last.x) : 0;
      last = p;
      crow(out, p.x, p.z, p.y, t + h1(from.x) * 3, dir, 1, o.scale ?? 1);
    },
  });
}

const lanternEmber: ProjDraw = {
  arc: 0.1,
  fly(c, p, dt, out) {
    const fl = 0.8 + 0.2 * Math.sin(c.time * 40 + p.id);
    quad(out, 'add', Kind.Glow, p.x, p.z + 0.02, p.y, 16 * fl, 16 * fl, FIRE, FIRE2, { p1: 1.5, inten: 0.9 });
    quad(out, 'add', Kind.Flame, p.x, p.z + 0.02, p.y, 8, 10, HOT, FIRE, { rot: p.ang + Math.PI / 2, inten: 1.6, e3: p.id });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.03) { p.mem.tr = 0; embers(c, p.x, p.z, p.y, 1, 0.02); }
  },
  land(c, p) {
    shape(c, { kind: Kind.Glow, layer: 'add', x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(8, 26, E.out), col: HOT, col2: FIRE2, alpha: E.fadeOut(0.3), life: 0.2, inten: 1.1 });
    embers(c, p.x, p.z, p.y, 5);
    c.sound('fire', 0.18, 1.4);
  },
};

const fx: HeroFx = {
  assets: [ATLAS, ATLAS_JSON],
  projectiles: { lanternEmber },

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    const l = pt(c, e.u, 'lantern') ?? pt(c, e.u, 'tip');
    if (e.slot === 'attack') {
      if (l) shape(c, { kind: Kind.Glow, layer: 'add', x: l.x, z: l.z + 0.03, y: l.y, w: E.lerp(6, 16, E.in), col: HOT, col2: FIRE2, life: wind, inten: 0.8 });
      return;
    }
    if (e.slot === 'cast') {
      // crows gather from the dusk onto his shoulders
      const p = c.pos(e.u);
      if (!p) return;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        crowFlight(c, { x: p.x + Math.cos(a) * 2, z: p.z + Math.sin(a) * 1.4, y: 2.2 }, e.u, wind, { lift: 0.3, delay: i * 0.03, scale: 0.9 });
      }
      if (l) shape(c, { kind: Kind.Glow, layer: 'add', x: l.x, z: l.z + 0.03, y: l.y, w: E.lerp(8, 34, E.in), col: FIRE, col2: DUSK, life: wind, inten: 0.9 });
      c.sound('dark', 0.3, 1.4);
      return;
    }
    // Harvest Moon wind-up: the lantern blazes and the world dims
    c.dir.darken(0.45, wind, 1.3, 0.6);
    c.dir.tint([1.1, 0.85, 0.7], wind, 1.3, 0.6);
    if (l) shape(c, { kind: Kind.Glow, layer: 'add', x: l.x, z: l.z + 0.03, y: l.y, w: E.lerp(10, 70, E.in), col: HOT, col2: FIRE2, alpha: E.fadeOut(0.85), life: wind + 0.2, inten: 1.1 });
    c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1.4, col: FIRE, r: 3, i: E.lerp(0.1, 0.6, E.in), life: wind + 0.2 });
    c.sound('fire', 0.4, 0.7);
  },

  fx: {
    crowPeck(c, e) {
      const from = pt(c, e.u, 'head');
      if (!from) return;
      crowFlight(c, { ...from, y: from.y + 0.2 }, e.target, 0.3, {
        lift: 0.6,
        done: () => {
          const t = chest(c, e.target);
          if (!t) return;
          c.vfx.burst({ x: t.x, z: t.z, y: t.y + 0.1, n: 5, speed: [0.5, 1.5], up: [0.3, 1.2], life: [0.4, 0.7], size: [1, 2], colors: [CROW2, CROW], kind: 'shard', gravity: 3, additive: false });
          shape(c, { kind: Kind.Sparkle, layer: 'add', x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(14, 2, E.out), col: FIRE, col2: FIRE2, life: 0.14, inten: 1.5 });
          c.sound('hit', 0.25, 1.6);
        },
      });
    },

    crowSwarm(c, e) {
      const dur = e.data.dur ?? 1.5;
      const N = 14;
      let t = 0;
      c.vfx.run({
        life: dur + 0.4,
        update: (dt) => {
          t += dt;
          const g = c.pos(e.target);
          if (g && h1(t * 50) < 0.25 && t < dur) c.vfx.burst({ x: g.x, z: g.z, y: 0.6, n: 1, speed: [0.5, 1.5], up: [-0.5, 0.5], life: [0.5, 0.8], size: [1, 2], colors: [CROW2, CROW], kind: 'shard', gravity: 2, additive: false, radius: 0.4 });
        },
        draw: (out) => {
          const g = c.pos(e.target);
          if (!g) return;
          const inK = Math.min(1, t / 0.25), outK = t > dur ? (t - dur) / 0.4 : 0;
          for (let i = 0; i < N; i++) {
            const ph = h1(i * 3.1) * 6.28, sp = 5 + h1(i * 1.7) * 3;
            const a = ph + t * sp * (i % 2 ? 1 : -1);
            const r = (0.35 + h1(i * 7.3) * 0.35) * (2.5 - 1.5 * inK + outK * 2);
            const y = 0.4 + h1(i * 5.1) * 0.9 + Math.sin(t * 4 + i) * 0.1 + outK * 1.5;
            crow(out, g.x + Math.cos(a) * r, g.z + Math.sin(a) * r * 0.6, y, t + i, a + (i % 2 ? Math.PI / 2 : -Math.PI / 2), 1 - outK, 0.8);
          }
          quad(out, 'fx', Kind.Smoke, g.x, g.z, 0.7, 60, 50, DUSK, CROW, { a: 0.3 * inK * (1 - outK), e3: e.t, inten: 0.6 });
        },
      });
      c.sound('dark', 0.4, 1.5);
      c.sound('whoosh', 0.35, 1.3);
    },

    harvestMoon(c, e) {
      const x = e.x, z = e.z;
      const A = atlas(c, ATLAS, ATLAS_JSON);
      const life = 2.4;
      let t = 0;
      const my = 3.6;
      c.vfx.run({
        life,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const rise = E.out(Math.min(1, t / 0.4)), fade = t > life - 0.5 ? (life - t) / 0.5 : 1;
          const y = my - (1 - rise) * 0.8;
          quad(out, 'add', Kind.Glow, x, z - 0.6, y, 90, 90, FIRE, FIRE2, { a: 0.5 * fade, p1: 1.8, inten: 0.5 });
          // 1:1 so its pixels match the heroes' (at 2x the 40 px moon read as a blocky red ball)
          if (A) sprite(out, A, 'moon', 0, x, z - 0.6, y, { scale: 1, col: [1.0, 0.76, 0.5], a: fade, layer: 'fx', inten: 1.05, bias: -60 });
          else quad(out, 'add', Kind.Orb, x, z - 0.6, y, 40, 40, HOT, FIRE, { a: fade, inten: 1.3 });
        },
      });
      // the ground beneath glows like an ember bed
      shape(c, { kind: Kind.Glow, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(40, 190, E.out), col: FIRE, col2: FIRE2, p1: 2.2, alpha: E.fadeInOut(0.1, 0.7), life: life, inten: 0.4 });
      c.vfx.light({ x, z: z - 0.4, y: 2.5, col: FIRE, r: 4.5, i: E.lerp(0.42, 0, E.in), life });
      c.sound('roar', 0.25, 1.8);
      c.sound('dark', 0.4, 0.8);
    },

    crowDive(c, e) {
      const g = c.pos(e.target);
      if (!g) return;
      const from = { x: g.x + (h1(e.t + (e.data.i ?? 0)) - 0.5) * 1.5, z: g.z - 0.6, y: 3.4 };
      crowFlight(c, from, e.target, 0.17, {
        lift: 0, scale: 1.3,
        done: () => {
          const t = chest(c, e.target), q = c.pos(e.target);
          if (!t || !q) return;
          shape(c, { kind: Kind.Flame, layer: 'add', x: t.x, z: t.z + 0.04, y: t.y + 0.1, w: 20, h: E.lerp(10, 40, E.out), col: HOT, col2: FIRE2, alpha: E.fadeOut(0.4), life: 0.35, inten: 1.3, e3: e.t });
          ring(c, q.x, q.z, FIRE, FIRE2, 50, 0.3, { thick: 0.22 });
          embers(c, t.x, t.z, t.y, 8, 0.2);
          c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 6, speed: [1, 2], up: [0.5, 1.5], life: [0.4, 0.7], size: [1, 2], colors: [CROW2, CROW], kind: 'shard', gravity: 3, additive: false });
          c.dir.shake(1.2, 0.08);
          c.sound('fire', 0.35, 1.1 + (e.data.i ?? 0) * 0.04);
        },
      });
    },
  },

  hit(c, e) {
    if (e.tag !== 'crows') return false;
    const t = chest(c, e.u);
    if (!t) return false;
    c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 2, speed: [0.5, 1.2], up: [0.2, 0.8], life: [0.3, 0.5], size: [1, 2], colors: [CROW2, CROW], kind: 'shard', gravity: 3, additive: false });
    return true;
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.25) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.point(uid, 'lantern');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y + 0.05, n: 1, speed: [0, 0.1], up: [0.3, 0.6], life: [0.3, 0.5], size: [1, 1], colors: [HOT, FIRE, FIRE2], kind: 'ember', inten: 1.5, drag: 1 });
  },
};

const glow = new Map<number, number>();

export default fx;
