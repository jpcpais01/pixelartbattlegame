/**
 * Mirelle, Tidecaller — Tide. Arrows of living water wrapped in a twin-strand
 * ribbon, crown splashes in baked pixel frames, healing wisps that arc to the
 * weakest ally, a rain cloud that heals and stings, and Maelstrom Shot: a
 * colossal arrow that bursts into a spinning whirlpool, then erupts as a geyser.
 */
import type { HeroFx, ProjDraw } from '../api';
import { DT } from '../../../sim/battle';
import { HEX_W } from '../../../sim/hex';
import {
  ASSETS, Kind, E, hexc, mixc, WHITE, GROUND, PPU, type C3, type FxCtx, type P3,
  chest, pt, sheet, drawSpr, quad, line, sprFx, groundRing, later, alive, h1, shape, clamp01,
} from './_kitA';
import { vexArc } from './vex';

const TIDE: C3 = hexc('#5cf0e0');
const TIDE2: C3 = hexc('#2a7bff');
const FOAM: C3 = hexc('#d8fff8');
const DEEP: C3 = hexc('#123a7a');
const CLOUD: C3 = [0.42, 0.52, 0.66];
const HEALC: C3 = hexc('#7dffc8');

function splashAt(c: FxCtx, x: number, z: number, delay = 0, scale = 1) {
  const S = sheet(c);
  if (!S) return;
  let t = -delay;
  c.vfx.run({
    life: 0.3 + delay,
    update: (dt) => { t += dt; },
    draw: (out) => {
      if (t < 0) return;
      const f = Math.min(4, Math.floor((t / 0.3) * 5));
      drawSpr(out, S.tex, S.r['splash' + f], x, z, 0, { inten: 1.1, scale });
    },
  });
}

function droplets(c: FxCtx, at: P3, n: number, speed = 2.2, up: [number, number] = [0.8, 2.6]) {
  c.vfx.burst({ x: at.x, z: at.z, y: at.y, n, speed: [speed * 0.3, speed], up, life: [0.3, 0.55], size: [1, 2], colors: [FOAM, TIDE, TIDE2], kind: 'square', gravity: 9, drag: 1.5, inten: 1.1 });
}

const tideArrow: ProjDraw = {
  arc: 0.08,
  fly(c, p, dt, out) {
    const S = sheet(c);
    // twin-strand water ribbon spiralling behind the arrow
    const dx = Math.cos(p.ang), dy = Math.sin(p.ang);
    for (let i = 1; i <= 7; i++) {
      const back = i * 0.07;
      const ph = c.time * 22 - i * 0.9;
      for (const s of [1, -1]) {
        const off = Math.sin(ph) * 0.06 * s * (1 - i / 9);
        quad(out, 'add', Kind.Square, p.x - dx * back - dy * off, p.z, p.y + dy * back * 0.9 - dx * off, 1, 1, i < 3 ? FOAM : s > 0 ? TIDE : TIDE2, TIDE2, { inten: 1.4 - i * 0.12 });
      }
    }
    if (S) drawSpr(out, S.tex, S.r.tideArrow, p.x, p.z, p.y, { anchor: 'center', rot: p.ang, inten: 1.05 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.035) {
      p.mem.tr = 0;
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.2], up: [-0.2, 0.2], life: [0.25, 0.4], size: [1, 1], colors: [FOAM, TIDE], kind: 'square', gravity: 6, inten: 1.1 });
    }
  },
  land(c, p) {
    const at = { x: p.x, z: p.z + 0.03, y: p.y };
    shape(c, { kind: Kind.Shock, x: at.x, z: at.z, y: at.y, w: E.lerp(6, 24, E.out), p1: 0.3, p2: E.lerp(0, 1, E.in), col: FOAM, col2: TIDE2, life: 0.2, inten: 1.2, e3: p.id });
    droplets(c, at, 7);
    const g = c.pos(p.target);
    if (g) splashAt(c, g.x, g.z + 0.05, 0.02);
    c.sound('heal', 0.15, 2);
  },
};

const maelstromArrow: ProjDraw = {
  arc: 0.12,
  fly(c, p, dt, out) {
    const S = sheet(c);
    const dx = Math.cos(p.ang), dy = Math.sin(p.ang);
    // a spiral of water coiling round the shaft
    for (let i = 0; i < 14; i++) {
      const back = i * 0.06;
      const ph = c.time * 26 - i * 0.7;
      const off = Math.sin(ph) * 0.14 * (1 - i / 16);
      const front = Math.cos(ph) > 0;
      quad(out, front ? 'add' : 'fx', Kind.Square, p.x - dx * back - dy * off, p.z + (front ? 0.02 : -0.02), p.y + dy * back * 0.9 - dx * off, i < 4 ? 2 : 1, i < 4 ? 2 : 1, i < 5 ? FOAM : TIDE, TIDE2, { inten: front ? 1.5 : 1 });
    }
    quad(out, 'add', Kind.Glow, p.x, p.z, p.y, 30, 30, TIDE, TIDE2, { p1: 1.8, inten: 0.7 });
    if (S) drawSpr(out, S.tex, S.r.bigArrow, p.x, p.z, p.y, { anchor: 'center', rot: p.ang, inten: 1.1 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.03) {
      p.mem.tr = 0;
      // wake rings shed along the flight
      c.vfx.shape({ kind: Kind.Ring, x: p.x - dx * 0.3, z: p.z, y: p.y + dy * 0.3, w: E.lerp(6, 18, E.out), h: E.lerp(10, 26, E.out), rot: p.ang, p1: 1, p2: E.lerp(0, 1), col: FOAM, col2: TIDE, life: 0.25, inten: 1.1 });
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 2, speed: [0.2, 0.6], up: [-0.4, 0.4], life: [0.3, 0.5], size: [1, 2], colors: [FOAM, TIDE, TIDE2], kind: 'square', gravity: 5, inten: 1.1 });
    }
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: TIDE, r: 1.6, i: 0.35, life: dt * 1.01 });
  },
};

/** the whirlpool: radius in world units, lasting `dur` seconds */
function maelstrom(c: FxCtx, uid: number, x: number, z: number, R: number, dur: number) {
  const W = R * 2 * PPU;
  let t = 0;
  const motes: { a: number; r: number; y: number; sp: number }[] = [];
  for (let i = 0; i < 26; i++) motes.push({ a: h1(i * 3 + uid) * Math.PI * 2, r: 0.3 + h1(i * 7) * 0.7, y: 0.05 + h1(i * 11) * 0.5, sp: 2 + h1(i) * 2 });
  c.vfx.run({
    life: dur + 0.5,
    update: (dt) => {
      t += dt;
      if (t < dur && c.vfx.rand() < 0.6) {
        const a = c.vfx.rand() * Math.PI * 2;
        c.vfx.burst({ x: x + Math.cos(a) * R * 0.9, z: z + Math.sin(a) * R * 0.9, y: 0.1, n: 1, speed: [0.6, 1.2], dir: a + Math.PI + 0.9, spread: 0.2, up: [0.3, 0.8], life: [0.3, 0.5], size: [1, 2], colors: [FOAM, TIDE], kind: 'square', gravity: 4, inten: 1.1 });
      }
    },
    draw: (out) => {
      const grow = E.outBack(clamp01(t / 0.3));
      const fade = t > dur ? Math.max(0, 1 - (t - dur) / 0.5) : 1;
      if (fade <= 0) return;
      const w = W * grow;
      const h = w * GROUND;
      // deep water bowl + two counter-rotating vortex layers + foam rim
      quad(out, 'fx', Kind.Disc, x, z, 0.01, w * 0.92, h * 0.92, DEEP, TIDE2, { p1: 3, a: 0.55 * fade, floor: true });
      quad(out, 'add', Kind.Vortex, x, z, 0.02, w, h, TIDE, TIDE2, { p1: 4, p2: 3, inten: 0.6 * fade, floor: true });
      quad(out, 'add', Kind.Vortex, x, z, 0.03, w * 0.6, h * 0.6, FOAM, TIDE, { p1: 3, p2: -4, inten: 0.48 * fade, floor: true });
      quad(out, 'add', Kind.Ring, x, z, 0.02, w, h, FOAM, TIDE, { p1: 2, p2: 0.35 + 0.2 * Math.sin(t * 9), inten: 0.7 * fade, floor: true });
      // spray motes circling inward
      for (const m of motes) {
        const rr = (m.r - ((t * 0.25 * m.sp) % 1) * 0.6 + 1) % 1;
        const a = m.a + t * m.sp * (1.6 - rr);
        const px = x + Math.cos(a) * rr * R, pz = z + Math.sin(a) * rr * R;
        quad(out, 'add', Kind.Square, px, pz, m.y * rr + 0.05, 1, 1, rr > 0.6 ? FOAM : TIDE, TIDE2, { inten: 1.1 * fade, bias: Math.sin(a) > 0 ? 3 : -3 });
      }
      // central spout
      quad(out, 'add', Kind.Flame, x, z + 0.02, 0.45, 12, 24, TIDE, TIDE2, { e3: 5, inten: 0.55 * fade });
    },
  });
  c.vfx.light({ x, z, y: 0.6, col: TIDE, r: R * 1.2, i: E.lerp(0.28, 0.1, E.out), life: dur });
  // pulses (sim deals damage every 0.4 s): foam ring collapses inward
  for (let i = 1; i < 5; i++) {
    shape(c, { kind: Kind.Ring, layer: 'add', flat: true, x, z, y: 0.03, w: E.lerp(W, W * 0.2, E.in), p1: 1, p2: E.lerp(0, 0.8), col: FOAM, col2: TIDE, life: 0.35, delay: i * 0.4 - 0.05, inten: 1 });
  }
  // collapse: geyser
  later(c, dur, () => {
    if (!c.battle) return;
    c.vfx.shape({ kind: Kind.Beam, x, z: z + 0.02, y: 1.6, w: 70, h: E.lerp(18, 0, E.in), rot: Math.PI / 2, col: FOAM, col2: TIDE, p2: 0.8, life: 0.4, inten: 1.2 });
    droplets(c, { x, z, y: 0.3 }, 22, 2.6, [3, 6]);
    groundRing(c, x, z, FOAM, TIDE2, W * 1.05, 0.4, { thick: 0.2 });
    for (let i = 0; i < 5; i++) { const a = i * 1.26; splashAt(c, x + Math.cos(a) * R * 0.6, z + Math.sin(a) * R * 0.5, i * 0.03); }
    c.dir.shake(2, 0.15);
    c.sound('heal', 0.4, 0.6);
    c.sound('boom', 0.35, 1.6);
  });
}

/** healing rain: cloud overhead, falling streaks, splashes */
function rain(c: FxCtx, x: number, z: number, R: number, dur: number) {
  const W = R * 2 * PPU;
  const drops: { x: number; z: number; y: number; v: number }[] = [];
  let t = 0;
  const N = 28;
  for (let i = 0; i < N; i++) {
    const a = h1(i * 5 + x * 10) * Math.PI * 2, r = Math.sqrt(h1(i * 13 + z * 7)) * R;
    drops.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.95, y: 2.4 + h1(i) * 1.2, v: 7 + h1(i * 3) * 2 });
  }
  c.vfx.run({
    life: dur + 0.5,
    update: (dt) => {
      t += dt;
      const fade = t > dur ? 0 : 1;
      for (const d of drops) {
        d.y -= d.v * dt;
        if (d.y <= 0) {
          if (fade) {
            if (c.vfx.rand() < 0.35) splashAt(c, d.x, d.z);
            else c.vfx.burst({ x: d.x, z: d.z, y: 0.02, n: 2, speed: [0.2, 0.6], up: [0.4, 0.9], life: [0.15, 0.25], size: [1, 1], colors: [FOAM, TIDE], kind: 'square', gravity: 8, inten: 1.1 });
          }
          const a = c.vfx.rand() * Math.PI * 2, r = Math.sqrt(c.vfx.rand()) * R;
          d.x = x + Math.cos(a) * r; d.z = z + Math.sin(a) * r * 0.95; d.y = 2.6 + c.vfx.rand() * 0.6;
          if (!fade) d.y = -99;
        }
      }
      // cloud billows
      if (t < dur && c.vfx.rand() < 0.5) {
        const a = c.vfx.rand() * Math.PI * 2, r = Math.sqrt(c.vfx.rand()) * R * 0.9;
        c.vfx.burst({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.8 - 0.1, y: 2.9, n: 1, speed: [0.05, 0.2], up: [-0.05, 0.1], life: [0.8, 1.3], size: [6, 10], colors: [CLOUD, mixc(CLOUD, DEEP, 0.3)], kind: 'smoke', additive: false, inten: 0.75 });
      }
    },
    draw: (out) => {
      const fadeIn = clamp01(t / 0.3);
      for (const d of drops) {
        if (d.y < 0 || d.y > 2.8) continue;
        quad(out, 'add', Kind.Square, d.x, d.z, d.y, 1, 3, FOAM, TIDE, { inten: 0.75 * fadeIn });
      }
      const fade = t > dur ? Math.max(0, 1 - (t - dur) / 0.5) : fadeIn;
      // cloud underside glow and ground pool
      quad(out, 'add', Kind.Glow, x, z - 0.1, 2.9, W * 0.9, 30, TIDE, DEEP, { p1: 1.4, inten: 0.35 * fade, a: 0.7 });
      quad(out, 'add', Kind.Ring, x, z, 0.02, W, W * GROUND, TIDE, TIDE2, { p1: 1, p2: 0.4, inten: 0.8 * fade, floor: true });
      quad(out, 'fx', Kind.Disc, x, z, 0.01, W * 0.96, W * GROUND * 0.96, mixc(TIDE2, DEEP, 0.5), TIDE2, { p1: 2, a: 0.25 * fade, floor: true });
    },
  });
  c.vfx.light({ x, z, y: 1.5, col: TIDE, r: R * 1.3, i: E.lerp(0.35, 0.2), life: dur });
}

const mirelle: HeroFx = {
  assets: ASSETS,

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      // water spirals onto the nock
      let t = 0;
      c.vfx.run({
        life: wind,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const q = pt(c, e.u, 'nock') ?? pt(c, e.u, 'tip');
          if (!q) return;
          const k = t / wind;
          for (let i = 0; i < 4; i++) {
            const a = t * 9 + (i * Math.PI) / 2, r = 0.35 * (1 - k);
            quad(out, 'add', Kind.Square, q.x + Math.cos(a) * r, q.z + 0.02, q.y + Math.sin(a) * r * 0.8, 1, 1, i % 2 ? FOAM : TIDE, TIDE2, { inten: 1.4 });
          }
          if (k > 0.6) quad(out, 'add', Kind.Glow, q.x, q.z + 0.02, q.y, 10, 10, TIDE, TIDE2, { p1: 1.5, inten: 0.9 });
        },
      });
      return;
    }
    const p = c.pos(e.u);
    if (!p) return;
    if (e.slot === 'cast') {
      // she lifts the bow; a water orb rises to seed the cloud
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(16, 38, E.outBack), p1: 1.4, p2: 3, col: TIDE, col2: TIDE2, alpha: E.fadeOut(0.8), life: wind + 0.2, inten: 0.85 });
      c.vfx.shape({ kind: Kind.Orb, follow: e.u, x: 0, z: 0.02, y: E.lerp(1.4, 3.2, E.in), w: E.lerp(4, 9, E.out), col: FOAM, col2: TIDE2, life: wind, inten: 1.3 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.2, n: 10, speed: [0, 0.2], up: [1.5, 3], life: [0.3, 0.5], size: [1, 2], colors: [FOAM, TIDE, TIDE2], kind: 'square', radius: 0.4, inten: 1.1 });
      c.sound('cast', 0.4, 1.2);
      return;
    }
    // Maelstrom wind-up: the tide coils around her and the colossal arrow forms on the string
    shape(c, { kind: Kind.Vortex, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(20, 60, E.outBack), p1: 3, p2: 3, col: TIDE, col2: TIDE2, alpha: E.fadeInOut(0.15, 0.85), life: wind + 0.1, inten: 0.9 });
    c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.3, n: 22, speed: [0, 0.2], up: [0.4, 1.6], life: [0.4, wind], size: [1, 2], colors: [FOAM, TIDE, TIDE2], kind: 'square', radius: 0.8, swirl: 3, inten: 1.1 });
    sprFx(c, 'bigArrow', wind, (k) => {
      const q = pt(c, e.u, 'nock') ?? chest(c, e.u);
      if (!q) return null;
      const f = c.facing(e.u);
      const rot = Math.atan2(f.fz * GROUND, f.fx);
      return { x: q.x + f.fx * 0.3, z: q.z + 0.04, y: q.y, anchor: 'center', rot, layer: 'add', alpha: Math.min(1, k * 2), inten: 0.6 + k * 0.6, flash: k > 0.9 ? 0.4 : 0 };
    });
    c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1, col: TIDE, r: 2, i: E.lerp(0.1, 0.45), life: wind });
    c.sound('charge', 0.55, 1.2);
    c.sound('heal', 0.25, 0.5);
  },

  impact(c, e) {
    if (e.slot === 'attack') {
      const q = pt(c, e.u, 'tip');
      if (q) shape(c, { kind: Kind.Shock, x: q.x, z: q.z + 0.03, y: q.y, w: E.lerp(4, 16, E.out), p1: 0.35, p2: E.lerp(0, 1, E.in), col: FOAM, col2: TIDE, life: 0.16, inten: 1.2, e3: e.t });
      c.sound('shoot', 0.3, 1.15 + (e.t % 4) * 0.04);
      return;
    }
    if (e.slot === 'special') {
      const q = pt(c, e.u, 'tip') ?? chest(c, e.u);
      if (q) {
        shape(c, { kind: Kind.Shock, x: q.x, z: q.z + 0.03, y: q.y, w: E.lerp(10, 50, E.out), p1: 0.25, p2: E.lerp(0, 1, E.in), col: FOAM, col2: TIDE2, life: 0.3, inten: 1.3, e3: e.t });
        droplets(c, q, 12, 2.4);
      }
      c.dir.shake(2, 0.12);
      c.sound('shoot', 0.7, 0.55);
      c.sound('whoosh', 0.5, 0.7);
    }
  },

  projectiles: { tideArrow, maelstromArrow },

  fx: {
    tideHeal(c, e) {
      // a healing wisp arcs from Mirelle to the weakest ally
      const from = pt(c, e.u, 'nock') ?? chest(c, e.u);
      if (!from) return;
      const life = 0.4;
      let t = 0;
      const start = { ...from };
      c.vfx.run({
        life,
        update: (dt) => {
          t += dt;
          const to = chest(c, e.target);
          if (!to) return;
          const k = t / life;
          const p = { x: start.x + (to.x - start.x) * k, z: start.z + (to.z - start.z) * k, y: start.y + (to.y - start.y) * k + Math.sin(Math.PI * k) * 0.8 };
          c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.1], up: [-0.3, 0.1], life: [0.2, 0.35], size: [1, 1], colors: [FOAM, HEALC, TIDE], kind: 'square', inten: 1.1 });
        },
        draw: (out) => {
          const to = chest(c, e.target);
          if (!to) return;
          const k = t / life;
          const p = { x: start.x + (to.x - start.x) * k, z: start.z + (to.z - start.z) * k + 0.03, y: start.y + (to.y - start.y) * k + Math.sin(Math.PI * k) * 0.8 };
          quad(out, 'add', Kind.Orb, p.x, p.z, p.y, 5, 5, FOAM, TIDE, { inten: 1.4 });
          quad(out, 'add', Kind.Glow, p.x, p.z, p.y, 12, 12, HEALC, TIDE2, { p1: 1.6, inten: 0.7 });
        },
      });
      later(c, life, () => {
        const to = chest(c, e.target);
        if (!to || !alive(c, e.target)) return;
        c.vfx.shape({ kind: Kind.Ring, follow: e.target, x: 0, z: 0.02, y: 0.9, w: E.lerp(10, 30, E.out), h: E.lerp(12, 34, E.out), p1: 1, p2: E.lerp(0, 1, E.in), col: FOAM, col2: HEALC, life: 0.3, inten: 1.1 });
        c.vfx.burst({ follow: e.target, x: 0, z: 0, y: 0.5, n: 4, speed: [0, 0.2], up: [0.8, 1.5], life: [0.35, 0.6], size: [1, 2], colors: [FOAM, HEALC, TIDE], kind: 'square', radius: 0.3, inten: 1.1 });
      });
    },

    healingRain(c, e) {
      const R = ((e.data.r ?? 2) + 0.4) * HEX_W;
      rain(c, e.x, e.z, R, e.data.dur ?? 3);
      // the orb bursts into the cloud
      c.vfx.shape({ kind: Kind.Glow, x: e.x, z: e.z - 0.1, y: 2.9, w: E.lerp(10, R * 2 * PPU, E.out), h: E.lerp(6, 34, E.out), col: FOAM, col2: TIDE2, alpha: E.fadeOut(0.3), life: 0.4, inten: 0.8 });
      groundRing(c, e.x, e.z, FOAM, TIDE2, R * 2 * PPU, 0.45, { thick: 0.15, from: 0.1 });
      c.sound('heal', 0.55, 0.8);
    },

    maelstrom(c, e) {
      const R = ((e.data.r ?? 2) + 0.3) * HEX_W;
      // arrow impact
      c.dir.hitstop(0.06);
      c.dir.shake(3, 0.25);
      c.dir.shock(e.x, e.z, 0.8, 150, 0.45);
      c.dir.flash(FOAM, 0.04, 0.12);
      groundRing(c, e.x, e.z, FOAM, TIDE2, R * 2 * PPU * 1.1, 0.4, { thick: 0.25, from: 0.05 });
      droplets(c, { x: e.x, z: e.z, y: 0.6 }, 18, 3.5, [2, 5]);
      c.vfx.shape({ kind: Kind.Sparkle, x: e.x, z: e.z + 0.03, y: 0.6, w: E.lerp(30, 4, E.out), col: WHITE, col2: TIDE, life: 0.18, inten: 1.5 });
      for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; splashAt(c, e.x + Math.cos(a) * 0.7, e.z + Math.sin(a) * 0.55, 0.02 * i); }
      c.sound('boom', 0.6, 1.1);
      c.sound('heal', 0.5, 0.5);
      maelstrom(c, e.u, e.x, e.z, R, e.data.dur ?? 2);
    },

    stormwheelHit() { /* drawn by Vex */ },
    arc: vexArc, // Vex's chain arc is routed by the previous enemy
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 7) - 0.5) * 0.2 };
    if (e.tag === 'rain' || e.tag === 'maelstrom') {
      droplets(c, at, 3, 1.4, [0.5, 1.5]);
      c.vfx.shape({ kind: Kind.Glow, x: at.x, z: at.z, y: at.y, w: E.lerp(6, 16, E.out), col: TIDE, col2: TIDE2, alpha: E.fadeOut(0.2), life: 0.18, inten: 0.9 });
      return true;
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 24 : 12, 3, E.out), col: WHITE, col2: TIDE, life: 0.1, inten: 1.9 });
    droplets(c, at, e.crit ? 9 : 4, e.crit ? 3 : 2);
    if (e.crit) {
      c.dir.hitstop(0.04);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.5, 1.15);
    } else if (e.tag === 'attack') c.sound('hit', 0.25, 1.15 + (e.t % 5) * 0.04);
    return true;
  },

  idle(c, uid, dt) {
    // tiny bubbles rise around her now and then
    if (c.vfx.rand() > dt * 1.5) return;
    const p = c.pos(uid);
    if (!p) return;
    c.vfx.burst({ x: p.x + (c.vfx.rand() - 0.5) * 0.5, z: p.z + 0.05, y: p.y + 0.2, n: 1, speed: [0, 0.05], up: [0.5, 0.8], life: [0.7, 1.1], size: [1, 1], colors: [FOAM, TIDE, TIDE2], kind: 'square', inten: 1.2 });
  },
};

void line;
export default mirelle;
