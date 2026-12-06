/**
 * Seren, Voidblade — Void.
 *  attack   Void Edge: a wide crystal crescent shadowed by a black void ribbon, crystal shards; every 3rd swing is an
 *           overhead cleave that cracks the ground. Rift-charged swings (after a cast) tear a vertical rift in the target.
 *  ability  Rift Lunge: space tears along the lunge path (black seam + violet edge), the origin rift keeps burning 2s
 *           with void flames over its 1-hex area, the target takes a crossing cut with a shard burst.
 *  special  Event Horizon: a singularity seed forms over the densest group while Seren drives his blade into the
 *           ground; then a black core with a spinning accretion ring, a 2-hex spiral and in-falling matter for 1.5s,
 *           collapsing into a violet implosion-explosion.
 */
import type { HeroFx } from '../api';
import {
  Kind, E, hexc, mixc, WHITE, DT, chest, pt, sAng, lerpP, ring, repeatFx, shape2, crescent, converge, nextCount,
  hexR, h1, put, after, type C3, type FxCtx, type P3,
} from './_kitB';
import { hexX, hexZ } from '../../../sim/hex';

const V0: C3 = hexc('#0c0418');
const V1: C3 = hexc('#2a0a50');
const V2: C3 = hexc('#4b1aa0');
const V3: C3 = hexc('#8a4aff');
const V4: C3 = hexc('#b46bff');
const V5: C3 = hexc('#e2c4ff');
const CY: C3 = hexc('#9fe8ff');

function shards(c: FxCtx, p: P3, dir: number, n: number, spd = 2.6, spread = 1.4) {
  c.vfx.burst({ x: p.x, z: p.z, y: p.y, n, speed: [spd * 0.4, spd], up: [0, 2.2], dir, spread, life: [0.25, 0.5], size: [1, 2], colors: [V5, V4, V2], kind: 'shard', gravity: 6, drag: 1.5, inten: 1.4 });
}

/** a vertical tear in space at p (dark slit with violet lips) */
function riftSlit(c: FxCtx, p: P3, h: number, life: number, o: { delay?: number; rot?: number } = {}) {
  const open = (k: number) => Math.sin(Math.PI * Math.min(1, k * 1.15)) ** 0.6;
  const rot = o.rot ?? Math.PI / 2;
  c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z + 0.03, y: p.y, w: (k) => h * (0.4 + 0.6 * open(k)), h: (k) => 2 + 7 * open(k), rot, col: V4, col2: V2, p2: 0.8, life, delay: o.delay, inten: 1.2, depthBias: 200 });
  c.vfx.shape({ kind: Kind.Square, layer: 'fx', x: p.x, z: p.z + 0.04, y: p.y, w: (k) => h * 0.8 * open(k), h: (k) => Math.max(1, 3 * open(k)), rot, col: V0, life, delay: o.delay, depthBias: 210 });
}

const fx: HeroFx = {
  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      const tip = pt(c, e.u, 'tip');
      if (tip) c.vfx.shape({ kind: Kind.Sparkle, x: tip.x, z: tip.z + 0.03, y: tip.y, w: E.lerp(8, 0, E.in), col: V5, col2: V3, life: 0.14, delay: wind * 0.5, inten: 1.5 });
      return;
    }
    if (e.slot === 'cast') {
      const tip = pt(c, e.u, 'tip') ?? { ...p, y: 1 };
      converge(c, tip.x, tip.z, tip.y, 1.1, 10, wind, [V5, V4, V3], { kind: 'square', size: [1, 2], swirl: 0.5, inten: 1.3, seed: e.t });
      c.vfx.shape({ kind: Kind.Runes, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(16, 40, E.outBack), p1: 2, p2: 3, col: V4, col2: V2, alpha: E.fadeOut(0.8), life: wind + 0.1, inten: 1.1 });
      c.vfx.light({ follow: e.u, x: 0, z: 0.4, y: 0.6, col: V3, r: 2, i: 0.6, life: wind });
      c.sound('cast', 0.4, 0.7);
      return;
    }
    // special: blade into the ground at Seren, singularity seed at the target cluster
    const u = c.battle.byId.get(e.u);
    const tc = u?.mem.hc, tr = u?.mem.hr;
    const tx = tc !== undefined && tr !== undefined ? hexX(tc, tr) : p.x, tz = tc !== undefined && tr !== undefined ? hexZ(tc, tr) : p.z;
    const R = hexR(2) * 30;
    c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, follow: e.u, x: 0, z: 0, y: 0, w: E.lerp(20, 70, E.out), p1: 9, p2: 1, col: V4, col2: V1, inten: E.lerp(0.4, 1.4), alpha: E.fadeOut(0.85), life: wind + 0.6, e3: e.t });
    repeatFx(c, wind, 0.06, () => {
      const q = c.pos(e.u);
      if (q) c.vfx.burst({ x: q.x, z: q.z, y: 0.1, n: 1, speed: [0, 0.2], up: [1.5, 2.8], life: [0.3, 0.5], size: [1, 2], colors: [V5, V4, V2], kind: 'shard', radius: 0.6, inten: 1.4 });
    });
    // the seed: rune warning + a dark point gathering matter
    c.vfx.shape({ kind: Kind.Runes, flat: true, x: tx, z: tz, y: 0.03, w: E.lerp(R * 0.6, R * 2, E.out), p1: -0.8, p2: 3, col: V3, col2: V1, alpha: E.fadeInOut(0.3, 0.85), life: wind + 0.1, inten: 0.9 });
    c.vfx.shape({ kind: Kind.Ring, x: tx, z: tz + 0.02, y: 2.6, w: E.lerp(2, 16, E.in), p1: 2, col: V5, col2: V3, life: wind, inten: 1.2, depthBias: 300 });
    c.vfx.shape({ kind: Kind.Disc, layer: 'fx', x: tx, z: tz + 0.03, y: 2.6, w: E.lerp(1, 12, E.in), p1: 1, col: V0, col2: V2, life: wind, depthBias: 302 });
    converge(c, tx, tz, 0.5, 2.6, 16, wind, [V5, V4, V3], { kind: 'square', size: [1, 2], swirl: 0.6, yTo: 2.6, inten: 1.2, seed: tx * 9 });
    c.dir.desat(0.25, wind * 0.6, wind * 0.4 + 1.5, 0.5);
    c.sound('charge', 0.5, 0.7);
    c.sound('dark', 0.4, 1.2);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const s = chest(c, e.u), t = chest(c, e.target);
    if (!s || !t) return;
    const ang = sAng(s, t);
    const wdir = Math.atan2(t.z - s.z, t.x - s.x);
    const n = nextCount('ser', e.u) % 3;
    const at = lerpP(s, t, 0.7);
    if (n < 2) {
      const m = n === 1;
      const a = ang + (m ? 1.3 : -1.3);
      crescent(c, at, a, { r: 22, span: 1.9, thick: 0.42, col: V5, col2: V3, life: 0.15, mirror: m, inten: 1.3 });
      crescent(c, at, a + (m ? 0.25 : -0.25), { r: 20, span: 1.7, thick: 0.3, col: V2, col2: V0, life: 0.18, delay: 0.03, mirror: m, layer: 'fx' });
      shards(c, t, wdir, 4);
      c.sound('slash', 0.38, 0.8 + n * 0.1);
    } else {
      // overhead cleave + ground crack
      crescent(c, { ...t, y: t.y + 0.1 }, Math.PI - 0.15 + (t.x < s.x ? 0.3 : -0.3), { r: 24, span: 1.5, thick: 0.45, col: V5, col2: V3, life: 0.15, mirror: t.x < s.x, inten: 1.35 });
      const tp = c.pos(e.target);
      if (tp) {
        c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: tp.x, z: tp.z, y: 0, w: 34, p1: 7, p2: 1, col: V4, col2: V1, inten: E.lerp(1.2, 0), alpha: E.fadeOut(0.5), life: 0.7, e3: e.t });
        ring(c, tp.x, tp.z, V4, V2, 40, 0.25, { thick: 0.2, inten: 1.1 });
        shards(c, { ...tp, y: 0.2 }, 0, 6, 2, 6.3);
      }
      c.dir.shake(1.5, 0.1);
      c.sound('slash', 0.42, 0.7);
      c.sound('hit', 0.3, 0.6);
    }
    c.vfx.light({ x: t.x, z: t.z + 0.3, y: t.y, col: V3, r: 1.4, i: 0.8, life: 0.15 });
  },

  fx: {
    riftHit(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      riftSlit(c, { ...t, y: t.y + 0.05 }, 30, 0.32, { delay: 0.04, rot: Math.PI / 2 + (h1(e.t) - 0.5) * 0.6 });
      converge(c, t.x, t.z + 0.05, t.y, 0.7, 8, 0.22, [V5, V4, V3], { kind: 'square', size: [1, 1], inten: 1.4, seed: e.t });
      c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.06, y: t.y, w: E.lerp(16, 2, E.in), col: V5, col2: V3, life: 0.2, delay: 0.2, inten: 1.5, depthBias: 220 });
      c.sound('dark', 0.3, 1.7);
    },

    riftLunge(c, e) {
      const o: P3 = { x: e.x, z: e.z, y: 0.85 };
      const d: P3 = { x: e.data.tx ?? e.x, z: e.data.tz ?? e.z, y: 0.85 };
      const ang = sAng(o, d);
      const len = Math.hypot((d.x - o.x) * 30, (d.z - o.z) * 30 * 0.766);
      const mid = lerpP(o, d, 0.5);
      // the seam of torn space along the path
      c.vfx.shape({ kind: Kind.Square, layer: 'fx', x: mid.x, z: mid.z + 0.02, y: mid.y, w: E.lerp(len * 0.3, len, E.out), h: (k) => (k < 0.6 ? 3 : 2), rot: ang, col: V0, alpha: E.fadeOut(0.5), life: 0.5, depthBias: 120 });
      c.vfx.shape({ kind: Kind.Beam, x: mid.x, z: mid.z + 0.01, y: mid.y, w: E.lerp(len * 0.3, len + 10, E.out), h: E.lerp(9, 1, E.in), rot: ang, col: V4, col2: V2, p2: 0.7, alpha: E.fadeOut(0.3), life: 0.32, inten: 1.0, depthBias: 110 });
      for (let i = 1; i <= 3; i++) {
        const q = lerpP(o, d, i / 4);
        c.vfx.shape({ kind: Kind.Glow, x: q.x, z: q.z, y: 0.8, w: 18, h: 30, col: V2, col2: V1, alpha: E.fadeOut(0.2), life: 0.25, delay: i * 0.03, inten: 0.45, p1: 1.5 });
      }
      c.vfx.burst({ x: mid.x, z: mid.z, y: 0.8, n: 10, speed: [0.2, 0.8], up: [-0.3, 0.6], life: [0.3, 0.6], size: [1, 2], colors: [V5, V4, V2], kind: 'shard', radius: len / 60, inten: 1.3 });
      // origin rift stands open briefly, then its scar burns for 2s over the 1-hex area
      riftSlit(c, { x: o.x, z: o.z, y: 0.9 }, 40, 0.6);
      const R = hexR(1);
      c.vfx.shape({ kind: Kind.Vortex, flat: true, x: o.x, z: o.z, y: 0.03, w: R * 2 * 30 * 0.9, p1: 4, p2: 4, col: V3, col2: V1, alpha: E.fadeInOut(0.08, 0.8), life: 2.1, inten: 0.75, depthBias: -20 });
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: o.x, z: o.z, y: 0, w: R * 2 * 30 * 0.8, p1: 9, p2: 1, col: V4, col2: V1, inten: (k: number) => 1.2 * (1 - k) * (0.7 + 0.3 * Math.sin(k * 40)), alpha: E.fadeOut(0.7), life: 2.1, e3: o.x * 5 + o.z });
      repeatFx(c, 2, 0.1, (i) => {
        const a = h1(i * 3.1 + o.x) * 6.28, r = Math.sqrt(h1(i * 1.7 + o.z)) * R * 0.85;
        const fx = o.x + Math.cos(a) * r, fz = o.z + Math.sin(a) * r;
        c.vfx.shape({ kind: Kind.Flame, x: fx, z: fz, y: 0.28, w: 9, h: 15, col: V4, col2: V1, alpha: E.fadeInOut(0.2, 0.5), life: 0.5, inten: 1.0, e3: i * 1.3 });
        if (i % 2 === 0) c.vfx.burst({ x: fx, z: fz, y: 0.3, n: 1, speed: [0, 0.2], up: [0.8, 1.6], life: [0.4, 0.6], size: [1, 2], colors: [V5, V4, V2], kind: 'ember', inten: 1.4 });
        if (i % 5 === 0) c.vfx.shape({ kind: Kind.Ring, flat: true, x: o.x, z: o.z, y: 0.03, w: E.lerp(R * 30, R * 2 * 30, E.out), p1: 1, p2: E.lerp(0.2, 1), col: V4, col2: V2, life: 0.35, inten: 0.9 });
      });
      c.vfx.light({ x: o.x, z: o.z + 0.3, y: 0.5, col: V3, r: 2.2, i: (k: number) => 0.6 * (1 - k), life: 2 });
      // the cut on the target
      after(c, 0.06, () => {
        const t = chest(c, e.target);
        if (!t) return;
        crescent(c, t, ang - 1.1, { r: 20, span: 1.6, thick: 0.4, col: V5, col2: V3, life: 0.15, inten: 1.4 });
        crescent(c, t, ang + 1.1, { r: 20, span: 1.6, thick: 0.4, col: V5, col2: CY, life: 0.15, delay: 0.05, mirror: true, inten: 1.4 });
        shards(c, t, Math.atan2(d.z - o.z, d.x - o.x), 10, 3.2);
        const tp = c.pos(e.target);
        if (tp) ring(c, tp.x, tp.z, V5, V3, 62, 0.3, { thick: 0.2, inten: 1.2 });
        c.vfx.light({ x: t.x, z: t.z + 0.3, y: t.y, col: V4, r: 2, i: E.lerp(0.6, 0), life: 0.25 });
        c.dir.hitstop(0.05);
        c.dir.shake(3, 0.15);
      });
      c.sound('blink', 0.45, 0.7);
      c.sound('slash', 0.5, 0.65);
    },

    eventHorizon(c, e) {
      const dur = e.data.dur ?? 1.5;
      const x = e.x, z = e.z, cy = 2.6;
      const R = hexR(2) * 30;
      // spiral of the pulled region (3-hex pull, 2-hex collapse)
      c.vfx.shape({ kind: Kind.Vortex, flat: true, x, z, y: 0.03, w: (k) => R * 2.2 * (1 - 0.15 * k), p1: 3, p2: 5, col: V2, col2: V1, alpha: E.fadeInOut(0.12, 0.92), life: dur, inten: 0.6, depthBias: -20 });
      c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0, w: R * 0.9, p1: 3, col: V0, col2: V1, alpha: (k) => 0.6 * E.fadeInOut(0.15, 0.9)(k), life: dur, depthBias: 2 });
      // accretion disc: flattened rings around the core, the near half drawn in front
      const grow = (k: number) => Math.min(1, k * dur / 0.25);
      c.vfx.shape({ kind: Kind.Shock, x, z: z - 0.03, y: cy, w: (k) => 40 * grow(k), p1: 0.35, p2: 0.1, col: V4, col2: V2, alpha: E.fadeInOut(0.1, 0.9), life: dur, inten: 0.8, depthBias: 300, e3: 2 });
      c.vfx.shape({ kind: Kind.Ring, x, z: z + 0.03, y: cy, w: (k) => (66 + Math.sin(k * 30) * 2) * grow(k), h: (k) => 18 * grow(k), p1: 3, p2: 0, col: V5, col2: V3, alpha: E.fadeInOut(0.1, 0.9), life: dur, inten: 1.0, depthBias: 306 });
      c.vfx.shape({ kind: Kind.Ring, x, z: z + 0.03, y: cy, w: (k) => (46 + Math.sin(k * 41) * 2) * grow(k), h: (k) => 12 * grow(k), p1: 2, p2: 0.3, col: V4, col2: V2, alpha: E.fadeInOut(0.1, 0.9), life: dur, inten: 0.9, depthBias: 306 });
      // the horizon itself: black core with a thin bright rim
      c.vfx.shape({ kind: Kind.Ring, x, z: z + 0.01, y: cy, w: (k) => (22 + Math.sin(k * 50) * 1) * grow(k), p1: 1, col: V5, col2: V4, alpha: E.fadeInOut(0.1, 0.95), life: dur, inten: 1.3, depthBias: 302 });
      c.vfx.shape({ kind: Kind.Disc, layer: 'fx', x, z: z + 0.02, y: cy, w: (k) => (20 + Math.sin(k * 50) * 1) * grow(k), p1: 1, col: V0, col2: V1, alpha: E.fadeInOut(0.08, 0.97), life: dur, depthBias: 304 });
      // a column of in-falling light between the group and the core
      c.vfx.shape({ kind: Kind.Beam, x, z: z + 0.01, y: cy / 2 + 0.1, w: cy * 30 * 0.82 + 6, h: (k) => 10 + Math.sin(k * 40) * 2, rot: Math.PI / 2, col: V3, col2: V1, p2: 1, alpha: (k) => 0.6 * E.fadeInOut(0.15, 0.85)(k), life: dur, inten: 0.6 });
      c.vfx.light({ x, z: z + 0.6, y: 0.5, col: V3, r: 3.2, i: (k: number) => 0.35 * E.fadeInOut(0.1, 0.9)(k), life: dur });
      // in-falling matter: glow motes and dark debris spiral inward
      repeatFx(c, dur - 0.15, 0.05, (i) => {
        converge(c, x, z, 0.3 + h1(i) * 0.8, 3.2, 2, 0.55, [V5, V4, V3], { kind: 'square', size: [1, 2], swirl: 0.7, yTo: cy * 0.7, inten: 1.1, seed: i * 7.7 });
        if (i % 2 === 0) converge(c, x, z, 0.1, 2.6, 2, 0.6, [hexc('#3a2a4a'), V1], { kind: 'square', size: [1, 2], swirl: 0.6, yTo: 0.6, additive: false, seed: i * 3.3 });
        if (i % 8 === 0) c.dir.shock(x, z, -0.6, 70, 0.5);
      });
      c.sound('dark', 0.7, 0.6);
      c.sound('charge', 0.4, 0.5);
    },

    horizonCollapse(c, e) {
      const x = e.x, z = e.z, cy = 2.6, gy = 0.55;
      const R = hexR(2) * 30;
      // implosion: rings snap into the core, then it falls onto the group
      c.vfx.shape({ kind: Kind.Ring, x, z: z + 0.03, y: cy, w: E.lerp(70, 4, E.in), h: E.lerp(30, 4, E.in), p1: 2, col: V5, col2: V3, life: 0.1, inten: 1.3, depthBias: 300 });
      c.vfx.shape({ kind: Kind.Beam, x, z: z + 0.04, y: (cy + gy) / 2, w: (cy - gy) * 30 * 0.82 + 10, h: E.lerp(10, 1, E.in), rot: Math.PI / 2, col: V4, col2: V2, p2: 0.5, life: 0.18, delay: 0.06, inten: 1.0, depthBias: 280 });
      c.vfx.shape({ kind: Kind.Sparkle, x, z: z + 0.05, y: gy, w: E.lerp(10, 52, E.out), col: V5, col2: V3, alpha: E.fadeOut(0.3), life: 0.26, delay: 0.08, inten: 1.25, depthBias: 260 });
      // explosion
      c.vfx.shape({ kind: Kind.Glow, x, z, y: gy, w: E.lerp(20, 100, E.out), col: V3, col2: V1, alpha: E.fadeOut(0.15), life: 0.3, delay: 0.08, inten: 0.55 });
      c.vfx.shape({ kind: Kind.Disc, layer: 'fx', x, z: z + 0.02, y: gy, w: E.lerp(30, 4, E.in), p1: 2, col: V0, col2: V2, life: 0.12, delay: 0.08, depthBias: 250 });
      ring(c, x, z, V5, V3, R * 2.4, 0.45, { delay: 0.08, thick: 0.14, inten: 1.2 });
      ring(c, x, z, V3, V1, R * 1.8, 0.5, { delay: 0.16, thick: 0.3, inten: 0.8 });
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: R * 1.8, p1: 14, p2: 1, col: V4, col2: V1, inten: E.lerp(1.6, 0), alpha: E.fadeOut(0.6), life: 1.4, delay: 0.08, e3: x * 3 + z });
      c.vfx.burst({ x, z, y: gy, n: 26, speed: [2.5, 5.5], up: [0.5, 3.5], life: [0.35, 0.7], size: [1, 3], colors: [V5, V4, V2], kind: 'shard', gravity: 6, drag: 1.2, delay: 0.08, inten: 1.4 });
      c.vfx.burst({ x, z, y: gy, n: 16, speed: [3, 6], up: [-0.5, 1.5], life: [0.15, 0.35], size: [1, 2], colors: [V5, V4, V3], kind: 'spark', gravity: 2, delay: 0.08, inten: 1.5 });
      c.vfx.burst({ x, z, y: 0.2, n: 10, speed: [1.2, 2.6], up: [0.3, 0.9], life: [0.5, 0.9], size: [4, 8], colors: [hexc('#3a2a5a'), V1], kind: 'smoke', drag: 3, additive: false, radius: 0.8, delay: 0.1 });
      c.vfx.light({ x, z: z + 0.6, y: 0.6, col: V4, r: 4.5, i: E.lerp(0.7, 0), life: 0.5, delay: 0.08 });
      after(c, 0.08, () => {
        c.dir.hitstop(0.07);
        c.dir.shake(5, 0.3);
        c.dir.shock(x, z, 1.1, 170, 0.5);
        c.dir.ca(0.6, 0.25);
        c.dir.flash(mixc(V4, WHITE, 0.3), 0.14, 0.15);
      });
      c.sound('boom', 0.85, 0.8);
      c.sound('dark', 0.6, 1.4);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 3 + e.u) - 0.5) * 0.25 };
    if (e.tag === 'riftBurn') {
      c.vfx.shape({ kind: Kind.Flame, x: at.x, z: at.z, y: at.y - 0.3, w: 10, h: 16, col: V4, col2: V1, alpha: E.fadeOut(0.4), life: 0.35, inten: 1.0, e3: e.t });
      return true;
    }
    if (e.tag === 'rift') return true; // riftHit draws the tear
    if (e.dtype === 'magic') {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(18, 3, E.out), col: V5, col2: V3, life: 0.14, inten: 1.5, depthBias: 220 });
      shards(c, at, h1(e.t) * 6.28, 5, 2.2, 6.3);
      c.sound('hit', 0.3, 0.8);
      return true;
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 22 : 12, 3, E.out), col: V5, col2: V3, life: 0.1, inten: 1.5, depthBias: 220 });
    if (e.crit) {
      const s = c.pos(e.src);
      const ang = s ? Math.atan2((t.z - s.z) * 0.766, t.x - s.x) : 0;
      crescent(c, at, ang - 1.7, { r: 26, span: 1.2, thick: 0.4, col: WHITE, col2: V4, life: 0.14, delay: 0.03, inten: 1.5 });
      shards(c, at, s ? Math.atan2(t.z - s.z, t.x - s.x) : 0, 8, 3.5);
      c.dir.hitstop(0.045);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.55, 0.85);
    } else c.sound('hit', 0.28, 0.8 + h1(e.t) * 0.3);
    return true;
  },

  idle(c, uid, _dt, out) {
    // rift charges: the blade hums with void light while empowered attacks remain
    const u = c.battle.byId.get(uid);
    const n = u?.mem.rift ?? 0;
    if (n <= 0) return;
    const tip = c.point(uid, 'tip'), hand = c.point(uid, 'handR');
    if (!tip || !hand) return;
    const T = c.time * 6 + uid;
    for (let i = 0; i < 3; i++) {
      const k = (i + 0.5) / 3;
      const q = lerpP(hand, tip, k);
      const pulse = 0.7 + 0.3 * Math.sin(T + i * 1.7);
      put(out, 'add', Kind.Glow, q.x, q.z + 0.02, q.y, 12 * pulse, 12 * pulse, V4, V1, { p1: 1.6, inten: 0.55 + 0.15 * n });
    }
    if (h1(Math.floor(c.time * 10) + uid) > 0.75) {
      const q = lerpP(hand, tip, h1(c.time + uid));
      c.vfx.burst({ x: q.x, z: q.z, y: q.y, n: 1, speed: [0, 0.2], up: [0.3, 0.8], life: [0.3, 0.5], size: [1, 1], colors: [V5, V4, V2], kind: 'square', inten: 1.5 });
    }
  },
};

void shape2;

export default fx;
