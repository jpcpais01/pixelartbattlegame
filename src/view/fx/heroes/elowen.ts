/**
 * Elowen of the Antler Wood. Spring green, birch white and petal gold:
 * hazel arrows trailing leaves, Heartwood blooms a flower on the healed ally,
 * Thornvolley fans three briar-bound arrows that root with thorn spikes, and
 * Spirit Stag sends a luminous stag galloping through the enemy line in a
 * wake of petals.
 */
import type { HeroFx, ProjDraw } from '../api';
import { DT } from '../../../sim/battle';
import { Kind, E, hexc, mixc, WHITE, PPU, HEIGHT, type C3, type FxCtx, type P3, chest, pt, shape, quad, line, later } from './_kitA';
import { ring, h1, atlas, sprite, repeatFx, after } from './_kitB';

const LEAF: C3 = hexc('#9ef07a');
const LEAF2: C3 = hexc('#2f8a5a');
const BIRCH: C3 = hexc('#f4f0e0');
const PETAL: C3 = hexc('#ffd8ec');
const GOLD: C3 = hexc('#ffe08a');
const SPIRIT: C3 = hexc('#d8fff0');
const ATLAS = '/art/fx/heroesB/atlas.png', ATLAS_JSON = '/art/fx/heroesB/atlas.json';

function leaves(c: FxCtx, x: number, z: number, y: number, n: number, o: { speed?: [number, number]; dir?: number; spread?: number } = {}) {
  c.vfx.burst({ x, z, y, n, speed: o.speed ?? [0.3, 1.2], up: [0.2, 0.9], dir: o.dir, spread: o.spread, life: [0.5, 1.0], size: [2, 3], colors: [LEAF, LEAF2], kind: 'petal', gravity: 1.2, drag: 2, additive: false });
}

/** an arrow drawn as a birch shaft with a glowing green head and fletching */
function arrow(out: Parameters<ProjDraw['fly']>[3], p: { x: number; z: number; y: number; ang: number }, len: number, head: C3, glow: C3, inten = 1) {
  const dx = Math.cos(p.ang), dy = Math.sin(p.ang);
  const tail: P3 = { x: p.x - (dx * len) / PPU, z: p.z, y: p.y + (dy * len) / (PPU * HEIGHT) };
  line(out, 'fx', tail, p, 1, BIRCH, { inten: 1, col2: hexc('#8a6a4a') });
  quad(out, 'add', Kind.Glow, p.x, p.z + 0.01, p.y, 9 * inten, 9 * inten, head, glow, { p1: 1.6, inten: 0.9 * inten });
  quad(out, 'add', Kind.Square, p.x, p.z + 0.02, p.y, 2, 2, WHITE, head, { inten: 1.6 });
  quad(out, 'fx', Kind.Square, tail.x, tail.z, tail.y, 3, 2, LEAF, LEAF2, { rot: p.ang, inten: 1 });
}

const hazelArrow: ProjDraw = {
  arc: 0.06,
  fly(c, p, dt, out) {
    arrow(out, p, 12, LEAF, LEAF2);
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.05) {
      p.mem.tr = 0;
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.15], up: [-0.1, 0.2], life: [0.2, 0.35], size: [1, 1], colors: [GOLD, LEAF], kind: 'glow', inten: 1.2 });
    }
  },
  land(c, p) {
    shape(c, { kind: Kind.Sparkle, layer: 'add', x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(14, 2, E.out), col: WHITE, col2: LEAF, life: 0.14, inten: 1.5 });
    leaves(c, p.x, p.z, p.y, 2);
    c.sound('arrowhit', 0.25, 1.1);
  },
};

const thornArrow: ProjDraw = {
  arc: 0.05,
  fly(c, p, dt, out) {
    arrow(out, p, 15, GOLD, LEAF2, 1.3);
    // briar coiling round the shaft
    const dx = Math.cos(p.ang), dy = Math.sin(p.ang);
    for (let i = 1; i <= 6; i++) {
      const b = i * 0.06, o = Math.sin(c.time * 30 - i) * 0.05;
      quad(out, 'fx', Kind.Square, p.x - dx * b - dy * o, p.z, p.y + dy * b - dx * o, 1, 1, i % 2 ? LEAF : LEAF2, LEAF2, { inten: 1.1 });
    }
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.04) { p.mem.tr = 0; leaves(c, p.x, p.z, p.y, 1, { speed: [0, 0.3] }); }
  },
  land(c, p) {
    const g = c.pos(p.target);
    if (!g) {
      leaves(c, p.x, p.z, 0.1, 3);
      return;
    }
    // thorns burst up around the rooted foe
    const A = atlas(c, ATLAS, ATLAS_JSON);
    let t = 0;
    c.vfx.run({
      life: 1.1,
      update: (dt) => { t += dt; },
      draw: (out) => {
        if (!A) return;
        const q = c.pos(p.target) ?? g;
        const grow = E.outBack(Math.min(1, t / 0.15)), fade = t > 0.85 ? 1 - (t - 0.85) / 0.25 : 1;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + p.id;
          sprite(out, A, 'thorn', i % 2, q.x + Math.cos(a) * 0.28, q.z + Math.sin(a) * 0.2 + (Math.sin(a) > 0 ? 0.02 : -0.02), 0, { scale: grow, a: fade, anchor: 'bottom', flip: Math.cos(a) < 0 });
        }
      },
    });
    ring(c, g.x, g.z, LEAF, LEAF2, 40, 0.3, { thick: 0.2 });
    leaves(c, g.x, g.z, 0.4, 5);
    c.sound('arrowhit', 0.4, 0.85);
  },
};

/** the spirit stag: a running silhouette of light (antlers, legs in a gallop cycle) */
function stag(out: Parameters<ProjDraw['fly']>[3], x: number, z: number, t: number, dir: number, a: number) {
  const s = dir < 0 ? -1 : 1;
  const gal = Math.sin(t * 22);
  const y0 = 0.55 + Math.abs(gal) * 0.12;
  // body, neck, head
  quad(out, 'add', Kind.Glow, x, z + 0.04, y0 + 0.1, 36, 22, SPIRIT, LEAF2, { a, p1: 1.4, inten: 0.42 });
  quad(out, 'add', Kind.Orb, x, z + 0.05, y0 + 0.08, 26, 12, BIRCH, LEAF, { a, inten: 0.85 });
  quad(out, 'add', Kind.Orb, x + s * 0.3, z + 0.05, y0 + 0.4, 9, 9, BIRCH, LEAF, { a, inten: 1 });
  // antlers
  for (const k of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const ax = x + s * (0.28 - i * 0.05) + k * 0.04, ay = y0 + 0.55 + i * 0.12;
      quad(out, 'add', Kind.Square, ax, z + 0.05, ay, 2, 2, WHITE, GOLD, { a, inten: 1.7 });
      if (i === 2) quad(out, 'add', Kind.Square, ax + s * 0.08, z + 0.05, ay + 0.05, 2, 2, WHITE, GOLD, { a, inten: 1.5 });
    }
  }
  // legs: two pairs scissoring
  for (let i = 0; i < 4; i++) {
    const ph = gal * (i % 2 ? 1 : -1);
    const lx = x + s * (i < 2 ? 0.2 : -0.18) + ph * 0.08;
    line(out, 'add', { x: lx, z: z + 0.04, y: y0 }, { x: lx + ph * 0.1, z: z + 0.04, y: Math.max(0.03, y0 - 0.45 + Math.abs(ph) * 0.1) }, 2, SPIRIT, { inten: 1.2, a });
  }
}

const fx: HeroFx = {
  assets: [ATLAS, ATLAS_JSON],
  projectiles: { hazelArrow, thornArrow },

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    const h = pt(c, e.u, 'tip') ?? chest(c, e.u);
    if (e.slot === 'cast') {
      if (h) shape(c, { kind: Kind.Glow, layer: 'add', x: h.x, z: h.z + 0.03, y: h.y, w: E.lerp(4, 22, E.in), col: GOLD, col2: LEAF2, life: wind, inten: 0.9 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.1, n: 8, speed: [0, 0.2], up: [0.6, 1.2], life: [0.4, 0.6], size: [2, 3], colors: [LEAF, LEAF2], kind: 'petal', radius: 0.45, additive: false });
      c.sound('charge', 0.25, 1.4);
      return;
    }
    // Spirit Stag: the wood answers with a rising ring of petals and a horn call
    const p = c.pos(e.u);
    if (!p) return;
    shape(c, { kind: Kind.Runes, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.02, w: E.lerp(30, 90, E.out), p1: 0.4, p2: 5, col: LEAF, col2: LEAF2, alpha: E.fadeInOut(0.2, 0.8), life: wind + 0.3, inten: 0.9 });
    c.vfx.burst({ x: p.x, z: p.z, y: 0.1, n: 18, speed: [0.2, 0.6], up: [0.8, 1.8], life: [0.6, 1.0], size: [2, 3], colors: [PETAL, GOLD], kind: 'petal', radius: 0.8, swirl: 2, additive: false });
    c.sound('holy', 0.35, 1.3);
  },

  fx: {
    heartwood(c, e) {
      // a petal wisp arcs to the ally and a flower blooms over them
      const from = pt(c, e.u, 'tip') ?? chest(c, e.u);
      if (!from) return;
      const start = { ...from };
      const life = 0.3;
      let t = 0;
      c.vfx.run({
        life,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const to = chest(c, e.target);
          if (!to) return;
          const k = Math.min(1, t / life);
          quad(out, 'add', Kind.Glow, start.x + (to.x - start.x) * k, start.z + (to.z - start.z) * k + 0.03, start.y + (to.y - start.y) * k + Math.sin(Math.PI * k) * 0.7, 10, 10, GOLD, LEAF2, { p1: 1.5, inten: 1 });
        },
      });
      later(c, life, () => {
        const q = chest(c, e.target), g = c.pos(e.target);
        if (!q || !g) return;
        const A = atlas(c, ATLAS, ATLAS_JSON);
        let s = 0;
        c.vfx.run({
          life: 0.7,
          update: (dt) => { s += dt; },
          draw: (out) => {
            const r = c.pos(e.target);
            if (!A || !r) return;
            const k = s / 0.7;
            sprite(out, A, 'flower_pink', 0, r.x, r.z + 0.05, r.y + 1.25 + k * 0.2, { scale: E.outBack(Math.min(1, k * 4)), a: k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1, layer: 'fx' });
          },
        });
        c.vfx.burst({ x: g.x, z: g.z, y: 0.2, n: 6, speed: [0.1, 0.4], up: [0.6, 1.2], life: [0.4, 0.7], size: [1, 2], colors: [PETAL, GOLD], kind: 'glow', radius: 0.25, inten: 1.2 });
        c.sound('heal', 0.2, 1.4);
      });
    },

    spiritStag(c, e) {
      const sx = e.x, sz = e.z, tx = e.data.tx, tz = e.data.tz;
      const dx = tx - sx, dz = tz - sz, L = Math.hypot(dx, dz) || 1;
      const speed = 8.3, life = L / speed;
      c.dir.slowmo(0.7, 0.4);
      let t = 0;
      c.vfx.run({
        life: life + 0.35,
        update: (dt) => {
          t += dt;
          if (t > life) return;
          const k = t / life;
          const x = sx + dx * k, z = sz + dz * k;
          c.vfx.burst({ x, z, y: 0.1, n: 2, speed: [0.2, 0.8], up: [0.3, 1.2], life: [0.5, 0.9], size: [2, 3], colors: [PETAL, GOLD, LEAF], kind: 'petal', radius: 0.2, additive: false });
          c.vfx.burst({ x, z, y: 0.5, n: 1, speed: [0, 0.2], up: [0.2, 0.6], life: [0.3, 0.5], size: [1, 2], colors: [SPIRIT, LEAF], kind: 'glow', radius: 0.3, inten: 0.9 });
        },
        draw: (out) => {
          const k = Math.min(1, t / life);
          const a = t < 0.08 ? t / 0.08 : t > life ? Math.max(0, 1 - (t - life) / 0.35) : 1;
          const x = sx + dx * k, z = sz + dz * k;
          stag(out, x, z, t, dx, a);
          quad(out, 'add', Kind.Glow, x, z, 0.02, 60, 18, LEAF, LEAF2, { a: a * 0.6, p1: 1.2, inten: 0.35, floor: true });
        },
      });
      // hoofprints that bloom with grass and flowers behind it
      const steps = Math.floor(L / 0.45);
      const A = atlas(c, ATLAS, ATLAS_JSON);
      for (let i = 1; i < steps; i++) {
        const k = i / steps, x = sx + dx * k + (h1(i) - 0.5) * 0.3, z = sz + dz * k + (h1(i * 3) - 0.5) * 0.25;
        let s = -k * life;
        c.vfx.run({
          life: k * life + 1.6,
          update: (dt) => { s += dt; },
          draw: (out) => {
            if (s < 0 || !A) return;
            const g = E.outBack(Math.min(1, s / 0.2)), f = s > 1.2 ? 1 - (s - 1.2) / 0.4 : 1;
            sprite(out, A, i % 3 === 0 ? 'flower_white' : i % 3 === 1 ? 'grass' : 'flower_gold', 0, x, z, 0, { scale: g, a: f, anchor: 'bottom', layer: 'fx', bias: -10 });
          },
        });
      }
      c.vfx.light({ x: (k: number) => sx + dx * Math.min(1, k * (life + 0.35) / life), z: (k: number) => sz + dz * Math.min(1, k * (life + 0.35) / life), y: 0.8, col: SPIRIT, r: 2.2, i: E.lerp(0.32, 0, E.in), life: life + 0.35 });
      repeatFx(c, life, 0.11, () => c.sound('step', 0.25, 0.7));
      c.sound('roar', 0.3, 1.5);
      c.sound('whoosh', 0.4, 0.8);
    },

    stagBlessing(c, e) {
      const g = c.pos(e.target);
      if (!g) return;
      shape(c, { kind: Kind.Glow, layer: 'add', follow: e.target, x: 0, z: 0.04, y: 0.7, w: E.lerp(16, 46, E.out), col: SPIRIT, col2: LEAF2, alpha: E.fadeOut(0.3), life: 0.6, inten: 0.7 });
      c.vfx.burst({ x: g.x, z: g.z, y: 0.2, n: 8, speed: [0.1, 0.5], up: [0.6, 1.4], life: [0.4, 0.8], size: [1, 2], colors: [WHITE, LEAF, GOLD], kind: 'glow', radius: 0.3, inten: 1.3 });
    },
  },

  hit(c, e) {
    if (e.dtype !== 'magic') return false;
    const t = chest(c, e.u);
    if (!t) return false;
    after(c, 0, () => leaves(c, t.x, t.z, t.y, 3, { speed: [0.8, 2] }));
    shape(c, { kind: Kind.Sparkle, layer: 'add', x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(18, 2, E.out), col: WHITE, col2: mixc(LEAF, GOLD, 0.5), life: 0.14, inten: 1.5 });
    c.sound('hit', 0.2, 1.3);
    return true;
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.7) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.point(uid, 'head');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y + 0.15, n: 1, speed: [0.05, 0.2], up: [-0.3, 0], life: [0.8, 1.2], size: [2, 2], colors: [LEAF, LEAF2], kind: 'petal', gravity: 0.4, additive: false });
  },
};

const glow = new Map<number, number>();

export default fx;
