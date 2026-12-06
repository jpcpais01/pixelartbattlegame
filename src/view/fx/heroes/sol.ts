/**
 * Sol, Pyrewright — Fire.
 *  passive  Kindling: embers drift off his flame hair and lance tip
 *  attack   Flame Lance: muzzle flare at the lance; a white-hot bolt with an ember wake; every 5th attack a rolling
 *           fireball (flame tongue + smoke wake) that bursts in a 1-hex fire blast
 *  ability  Sunflare Barrage: a small sun and solar sigil build above Sol, then 5 high-arcing comets, each landing
 *           in a compact fire blast
 *  special  Cataclysm: the sky turns infernal and a fire sigil marks the 2-hex target while Sol calls it down;
 *           a baked pixel meteor plunges in with a flame trail, then hitstop + impact flash + double shock,
 *           fire column, mushroom of flame, debris and a scorched, burning crater for 3s
 */
import type { HeroFx, ProjDraw } from '../api';
import {
  Kind, E, hexc, mixc, WHITE, DT, chest, pt, ring, puff, repeatFx, converge, hexR, h1, put, atlas, sprite, after,
  type C3, type FxCtx, type P3,
} from './_kitB';
import { hexX, hexZ } from '../../../sim/hex';

const F0: C3 = hexc('#3a0c04');
const F1: C3 = hexc('#a8240a');
const F2: C3 = hexc('#ff3a1a');
const F3: C3 = hexc('#ff9a2a');
const F4: C3 = hexc('#ffd36a');
const F5: C3 = hexc('#fff4d0');
const SMOKE: C3 = hexc('#4a3a36');
const SMOKE2: C3 = hexc('#2a2224');
const ATLAS = '/art/fx/heroesB/atlas.png';
const ATLAS_J = '/art/fx/heroesB/atlas.json';

function embers(c: FxCtx, p: P3, n: number, o: { speed?: [number, number]; up?: [number, number]; radius?: number; delay?: number; life?: [number, number] } = {}) {
  c.vfx.burst({ x: p.x, z: p.z, y: p.y, n, speed: o.speed ?? [0.3, 1.2], up: o.up ?? [1, 2.4], life: o.life ?? [0.4, 0.8], size: [1, 2], colors: [F5, F4, F3, F2], kind: 'ember', gravity: -0.5, drag: 1.5, radius: o.radius, delay: o.delay, inten: 1.6 });
}

/** compact fire explosion of radius r (units) */
function blast(c: FxCtx, x: number, z: number, r: number, big: boolean) {
  const px = r * 60;
  c.vfx.shape({ kind: Kind.Glow, x, z, y: 0.4, w: E.lerp(px * 0.3, px * 0.8, E.out), col: F3, col2: F1, alpha: E.fadeOut(0.15), life: 0.2, inten: 0.6 });
  c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x, z: z + 0.02, y: (k) => 0.35 + k * 0.4, w: E.lerp(px * 0.3, px * 0.55, E.out), h: E.lerp(px * 0.4, px * 0.8, E.out), col: F4, col2: F2, alpha: E.fadeOut(0.3), life: 0.4, inten: 1.0, e3: x * 3 + z });
  if (big) c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x: x + 0.25, z: z + 0.04, y: (k) => 0.3 + k * 0.5, w: px * 0.3, h: px * 0.5, col: F3, col2: F1, alpha: E.fadeOut(0.3), life: 0.45, delay: 0.05, inten: 1.0, e3: x });
  ring(c, x, z, F4, F1, px * 1.15, 0.3, { thick: 0.2, inten: 0.9 });
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: px * 0.9, p1: 9, p2: 1, col: F3, col2: F0, inten: E.lerp(1.2, 0), alpha: E.fadeOut(0.6), life: big ? 1.2 : 0.8, e3: x * 7 + z });
  c.vfx.burst({ x, z, y: 0.4, n: big ? 14 : 8, speed: [1.5, 3.5], up: [0.5, 3], life: [0.2, 0.45], size: [1, 2], colors: [F5, F4, F3], kind: 'spark', gravity: 5, inten: 1.6 });
  embers(c, { x, z, y: 0.4 }, big ? 8 : 4, { speed: [0.5, 1.5], radius: r * 0.4 });
  puff(c, x, z, big ? 6 : 3, [0.42, 0.34, 0.32], [4, 7], { y: 0.5, speed: [0.4, 1.2], up: [0.4, 1], delay: 0.1 });
  c.vfx.light({ x, z: z + 0.5, y: 0.4, col: F3, r: r + 1.2, i: E.lerp(big ? 0.9 : 0.6, 0), life: 0.35 });
  c.dir.shake(big ? 2.5 : 1.2, big ? 0.15 : 0.08);
  c.sound('boom', big ? 0.5 : 0.32, big ? 1.2 : 1.6);
}

function trail(c: FxCtx, p: { x: number; z: number; y: number; mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

const firebolt: ProjDraw = {
  arc: 0.05,
  fly(c, p, dt) {
    c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z, y: p.y, w: 15, h: 5, rot: p.ang, col: F5, col2: F3, p2: 0.3, life: dt * 1.01, inten: 1.5 });
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: p.y, w: 14, col: F3, col2: F1, p1: 1.6, life: dt * 1.01, inten: 0.8 });
    trail(c, p, dt, 0.02, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.3], up: [0, 0.6], life: [0.15, 0.3], size: [1, 2], colors: [F4, F3, F2, F1], kind: 'square', inten: 1.5 }));
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: F3, r: 1.3, i: 0.7, life: dt * 1.01 });
  },
  land(c, p) {
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z + 0.05, y: p.y, w: E.lerp(8, 22, E.out), col: F4, col2: F2, alpha: E.fadeOut(0.2), life: 0.18, inten: 1.0 });
    c.vfx.shape({ kind: Kind.Flame, x: p.x, z: p.z + 0.06, y: p.y + 0.1, w: 10, h: 16, col: F4, col2: F2, alpha: E.fadeOut(0.3), life: 0.3, inten: 1.1, e3: p.id });
    c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 6, speed: [1, 2.6], up: [-0.5, 2], life: [0.15, 0.35], size: [1, 2], colors: [F5, F4, F3], kind: 'spark', gravity: 4, inten: 1.6 });
  },
};

const fireball: ProjDraw = {
  arc: 0.12,
  fly(c, p, dt) {
    c.vfx.shape({ kind: Kind.Flame, x: p.x, z: p.z, y: p.y, w: 14, h: 22, rot: p.ang - Math.PI / 2, col: F4, col2: F2, life: dt * 1.01, inten: 1.2, e3: p.id });
    c.vfx.shape({ kind: Kind.Orb, x: p.x, z: p.z + 0.01, y: p.y, w: 8, col: F5, col2: F3, life: dt * 1.01, inten: 1.3 });
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: p.y, w: 26, col: F3, col2: F1, p1: 1.8, life: dt * 1.01, inten: 0.7 });
    trail(c, p, dt, 0.018, () => {
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0.1, 0.5], up: [0.2, 0.8], life: [0.25, 0.45], size: [1, 2], colors: [F5, F4, F3, F2], kind: 'ember', inten: 1.6 });
      if (h1(p.mem.tr * 1000 + p.x) > 0.6) c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.2], up: [0.3, 0.6], life: [0.4, 0.6], size: [3, 5], colors: [SMOKE, SMOKE2], kind: 'smoke', additive: false, drag: 2 });
    });
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: F3, r: 2, i: 0.6, life: dt * 1.01 });
  },
  land(c, p) {
    c.vfx.shape({ kind: Kind.Sparkle, x: p.x, z: p.z + 0.05, y: p.y, w: E.lerp(24, 4, E.out), col: F5, col2: F3, life: 0.14, inten: 1.5 });
  },
};

const sunflare: ProjDraw = {
  arc: 0.55,
  fly(c, p, dt) {
    const spin = c.time * 14 + p.id;
    c.vfx.shape({ kind: Kind.Orb, x: p.x, z: p.z, y: p.y, w: 7, col: F5, col2: F3, life: dt * 1.01, inten: 1.4 });
    c.vfx.shape({ kind: Kind.Sparkle, x: p.x, z: p.z + 0.01, y: p.y, w: 15, rot: spin, col: F4, col2: F2, life: dt * 1.01, inten: 1.2 });
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: p.y, w: 20, col: F3, col2: F1, p1: 1.8, life: dt * 1.01, inten: 0.65 });
    trail(c, p, dt, 0.016, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.25], up: [-0.2, 0.3], life: [0.2, 0.4], size: [1, 2], colors: [F5, F4, F3, F1], kind: 'glow', inten: 0.9 }));
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: F3, r: 1.5, i: 0.6, life: dt * 1.01 });
  },
  land() { /* fireBlast fx draws the burst */ },
};

const fx: HeroFx = {
  assets: [ATLAS, ATLAS_J],
  projectiles: { firebolt, fireball, sunflare },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      const tip = pt(c, e.u, 'tip');
      if (tip) {
        c.vfx.shape({ kind: Kind.Glow, x: tip.x, z: tip.z + 0.03, y: tip.y, w: E.lerp(4, e.variant === 1 ? 18 : 10, E.in), col: F3, col2: F1, life: wind, inten: 0.6 });
        if (e.variant === 1) converge(c, tip.x, tip.z, tip.y, 0.7, 8, wind, [F5, F4, F3], { kind: 'square', size: [1, 2], inten: 1.5, seed: e.t });
      }
      return;
    }
    if (e.slot === 'cast') {
      // a small sun forms above Sol inside a turning solar sigil
      const h = c.point(e.u, 'head') ?? { ...p, y: 1.7 };
      const sy = h.y + 0.75;
      c.vfx.shape({ kind: Kind.Runes, follow: e.u, x: 0, z: -0.05, y: sy - p.y, w: E.lerp(8, 40, E.outBack), p1: 2.2, p2: 3, col: F3, col2: F1, alpha: E.fadeOut(0.85), life: wind + 0.25, inten: 0.85 });
      c.vfx.shape({ kind: Kind.Orb, follow: e.u, x: 0, z: 0.02, y: sy - p.y, w: E.lerp(2, 10, E.out), col: F4, col2: F2, life: wind + 0.15, inten: 1.1 });
      c.vfx.shape({ kind: Kind.Glow, follow: e.u, x: 0, z: 0.01, y: sy - p.y, w: E.lerp(6, 24, E.out), col: F3, col2: F1, alpha: E.fadeOut(0.8), life: wind + 0.25, inten: 0.45 });
      converge(c, p.x, p.z, 0.3, 1.4, 12, wind, [F5, F4, F3], { kind: 'ember', size: [1, 2], swirl: 0.5, yTo: sy, inten: 1.5, seed: e.t });
      c.vfx.light({ follow: e.u, x: 0, z: 0.5, y: sy - p.y, col: F3, r: 2.5, i: E.lerp(0.2, 0.6), life: wind + 0.2 });
      c.sound('charge', 0.35, 1.4);
      return;
    }
    // special: sigil at the target cluster, infernal sky
    const u = c.battle.byId.get(e.u);
    const mc = u?.mem.mc, mr = u?.mem.mr;
    const tx = mc !== undefined && mr !== undefined ? hexX(mc, mr) : p.x, tz = mc !== undefined && mr !== undefined ? hexZ(mc, mr) : p.z;
    const R = hexR(2) * 60;
    c.dir.sky(hexc('#2a0a06'), hexc('#c2401a'), hexc('#6a2a1a'), 0.3, wind * 0.7, wind + 1.4, 1.2);
    c.vfx.shape({ kind: Kind.Runes, flat: true, x: tx, z: tz, y: 0.03, w: E.lerp(R * 0.4, R, E.outBack), p1: 1.2, p2: 4, col: F3, col2: F1, alpha: E.fadeInOut(0.2, 0.97), life: wind + 0.85, inten: 1.0 });
    c.vfx.shape({ kind: Kind.Ring, flat: true, x: tx, z: tz, y: 0.03, w: R * 1.02, p1: 1, p2: (k) => 0.5 - 0.4 * Math.sin(k * 30), col: F4, col2: F2, life: wind + 0.85, inten: 0.9 });
    // Sol points the lance skyward: fire column from the tip
    const tip = pt(c, e.u, 'tip') ?? { ...p, y: 1.6 };
    c.vfx.shape({ kind: Kind.Beam, x: tip.x, z: tip.z + 0.02, y: tip.y + 2, w: 110, h: E.lerp(2, 8, E.in), rot: Math.PI / 2, col: F4, col2: F2, p2: 0.6, alpha: E.fadeInOut(0.4, 0.85), life: wind, inten: 1.2 });
    converge(c, tip.x, tip.z, tip.y, 1.5, 14, wind, [F5, F4, F3], { kind: 'ember', size: [1, 2], swirl: 0.8, inten: 1.5, seed: e.t });
    c.vfx.light({ follow: e.u, x: 0, z: 0.4, y: 1.4, col: F3, r: 3, i: E.lerp(0.2, 0.6), life: wind });
    c.sound('charge', 0.5, 0.8);
    c.sound('roar', 0.3, 1.5);
  },

  impact(c, e) {
    if (e.slot === 'attack') {
      const tip = pt(c, e.u, 'tip');
      if (tip) {
        c.vfx.shape({ kind: Kind.Sparkle, x: tip.x, z: tip.z + 0.04, y: tip.y, w: E.lerp(e.variant === 1 ? 22 : 13, 2, E.out), col: F5, col2: F3, life: 0.12, inten: 1.5 });
        c.vfx.burst({ x: tip.x, z: tip.z, y: tip.y, n: e.variant === 1 ? 6 : 3, speed: [0.3, 1], up: [0.5, 1.5], life: [0.2, 0.4], size: [1, 2], colors: [F5, F4, F3], kind: 'ember', inten: 1.6 });
      }
      c.sound('shoot', 0.32, e.variant === 1 ? 0.6 : 0.85 + h1(e.t) * 0.1);
      c.sound('whoosh', e.variant === 1 ? 0.4 : 0.2, 1.4);
      return;
    }
    if (e.slot === 'cast') {
      const p = c.pos(e.u);
      if (!p) return;
      c.vfx.shape({ kind: Kind.Sparkle, follow: e.u, x: 0, z: 0.03, y: 2.4, w: E.lerp(36, 4, E.out), col: F5, col2: F3, life: 0.2, inten: 1.5 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 2.4, n: 10, speed: [1, 2.5], up: [-0.5, 1.5], life: [0.2, 0.4], size: [1, 2], colors: [F5, F4, F3], kind: 'spark', gravity: 2, inten: 1.6 });
      c.sound('spell', 0.45, 0.8);
    }
  },

  fx: {
    fireBlast(c, e) {
      const r = e.data.r ?? 1;
      blast(c, e.x, e.z, r >= 1 ? hexR(1) * 0.8 : 0.75, r >= 1);
    },

    meteor(c, e) {
      const A = atlas(c, ATLAS, ATLAS_J);
      const fall = e.data.fall ?? 0.8;
      const x = e.x, z = e.z;
      const sx = x - 2.6, sz = z - 2.2, sy = 10;
      const pos = (k: number) => {
        const kk = E.in(Math.min(1, k));
        return { x: sx + (x - sx) * kk, z: sz + (z - sz) * kk, y: sy + (0.4 - sy) * kk };
      };
      const ang = Math.atan2((z - sz) * 0.766 + sy * 0.82, x - sx); // screen travel angle
      let t = 0;
      c.vfx.run({
        life: fall,
        update: (dt) => {
          t += dt;
          const q = pos(t / fall);
          c.vfx.burst({ x: q.x, z: q.z, y: q.y, n: 3, speed: [0.2, 0.8], up: [0.2, 1.2], life: [0.25, 0.5], size: [1, 2], colors: [F5, F4, F3, F2], kind: 'ember', radius: 0.15, inten: 1.6 });
          if (h1(t * 97) > 0.4) c.vfx.burst({ x: q.x, z: q.z, y: q.y + 0.2, n: 1, speed: [0, 0.2], up: [0.2, 0.5], life: [0.5, 0.8], size: [5, 9], colors: [SMOKE, SMOKE2], kind: 'smoke', additive: false, drag: 2 });
        },
        draw: (out) => {
          const k = t / fall;
          const q = pos(k);
          // flame trail: tongues behind the rock, fading back along the path
          for (let i = 5; i >= 1; i--) {
            const b = pos(Math.max(0, k - i * 0.035));
            const s = 1 - i * 0.14;
            put(out, i > 2 ? 'fx' : 'add', Kind.Flame, b.x, b.z, b.y, 34 * s, 50 * s, i > 2 ? F3 : F4, i > 2 ? F1 : F2, { rot: ang + Math.PI / 2, inten: i > 2 ? 1.0 : 0.8, e3: i * 2.3, bias: -i });
          }
          put(out, 'add', Kind.Glow, q.x, q.z, q.y, 80, 80, F3, F1, { p1: 1.8, inten: 0.55 });
          if (A) sprite(out, A, 'meteor', Math.floor(t * 16) % 4, q.x, q.z + 0.01, q.y, { layer: 'fx', inten: 1.15, bias: 4, scale: 2 });
          else put(out, 'fx', Kind.Orb, q.x, q.z + 0.01, q.y, 20, 20, F2, F0, { inten: 1.2, bias: 4 });
          put(out, 'add', Kind.Glow, q.x + 0.2, q.z + 0.02, q.y - 0.25, 30, 30, F5, F3, { p1: 2.2, inten: 0.45, bias: 5 });
          // the ground lights up under the incoming rock
          put(out, 'add', Kind.Glow, x, z, 0.03, 140 * (0.3 + 0.7 * k), 140 * 0.766 * (0.3 + 0.7 * k), F3, F1, { p1: 1.4, inten: 0.35 + 0.5 * k, bias: -40 });
          out.lights.push({ x: out.cam.sx(x), y: out.cam.sy(z, 0), z: 20, r: 120 * k + 20, col: F3, i: 0.15 + 0.6 * k * k });
        },
      });
      after(c, fall * 0.35, () => c.dir.speedLines(0.6, fall * 0.65, x, z));
      c.sound('whoosh', 0.6, 0.45);
      c.sound('roar', 0.4, 0.7);
    },

    meteorImpact(c, e) {
      const dur = e.data.dur ?? 3;
      const x = e.x, z = e.z;
      const R = hexR(e.data.r ?? 2);
      const px = R * 60;
      // impact frame
      c.dir.hitstop(0.09);
      c.dir.flash(F4, 0.22, 0.2);
      c.dir.shake(7, 0.45);
      c.dir.shock(x, z, 1.3, 190, 0.6);
      c.dir.ca(0.7, 0.3);
      c.dir.zoom(1.08, x, z, 0.05, 0.12, 0.5);
      c.vfx.shape({ kind: Kind.Glow, x, z, y: 0.6, w: E.lerp(50, px * 0.9, E.out), col: F3, col2: F1, alpha: E.fadeOut(0.1), life: 0.18, inten: 0.45 });
      c.vfx.shape({ kind: Kind.Beam, x, z: z + 0.02, y: 2.2, w: 130, h: E.lerp(24, 1, E.in), rot: Math.PI / 2, col: F4, col2: F2, p2: 0.6, life: 0.28, inten: 0.85 });
      ring(c, x, z, F4, F2, px * 1.25, 0.4, { thick: 0.14, inten: 1.1 });
      ring(c, x, z, F3, F1, px * 1.05, 0.55, { thick: 0.3, inten: 1.0, delay: 0.07 });
      ring(c, x, z, hexc('#c8a080'), SMOKE, px * 1.5, 0.7, { thick: 0.2, inten: 0.6, delay: 0.12, layer: 'add' });
      // mushroom of flame
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3, r = 0.35 + h1(i) * 0.5;
        c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.7, y: (k) => 0.4 + k * (0.8 + h1(i * 3) * 0.6), w: E.lerp(16, 30 + h1(i * 5) * 14, E.out), h: E.lerp(20, 44, E.out), col: i % 2 ? F3 : F2, col2: F1, alpha: E.fadeOut(0.3), life: 0.6 + h1(i * 7) * 0.3, delay: i * 0.025, inten: 1.0, e3: i * 3.1 });
      }
      c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x, z: z + 0.05, y: (k) => 0.8 + k * 1.4, w: E.lerp(24, 44, E.out), h: E.lerp(40, 64, E.out), col: F4, col2: F2, alpha: E.fadeOut(0.3), life: 0.7, inten: 1.0, e3: 9 });
      c.vfx.shape({ kind: Kind.Flame, x, z: z + 0.06, y: (k) => 0.7 + k * 1.2, w: E.lerp(14, 24, E.out), h: E.lerp(24, 36, E.out), col: F5, col2: F3, alpha: E.fadeOut(0.2), life: 0.45, inten: 0.8, e3: 4 });
      // crater + scorched burning ground for the burn duration
      c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0, w: px * 0.55, p1: 3, col: hexc('#1e1210'), col2: hexc('#3a1a10'), alpha: E.fadeOut(0.8), life: dur + 0.5, depthBias: 4 });
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: px * 1.05, p1: 15, p2: 1, col: F3, col2: F0, inten: (k: number) => (k < 0.1 ? 1.6 : 0.9 * (1 - k)) * (0.8 + 0.2 * Math.sin(k * 60)), alpha: E.fadeOut(0.8), life: dur + 0.5, e3: x * 11 + z, depthBias: 5 });
      repeatFx(c, dur, 0.09, (i) => {
        const a = h1(i * 2.7 + x) * 6.28, r = Math.sqrt(h1(i * 1.3 + z)) * R * 0.85;
        const fx2 = x + Math.cos(a) * r, fz = z + Math.sin(a) * r * 0.9;
        const fade = 1 - i * 0.09 / dur;
        c.vfx.shape({ kind: Kind.Flame, layer: i % 2 ? 'fx' : 'add', x: fx2, z: fz, y: 0.25, w: 8 + 6 * fade, h: 12 + 10 * fade, col: F3, col2: F1, alpha: E.fadeInOut(0.2, 0.5), life: 0.55, inten: i % 2 ? 1.0 : 0.85, e3: i * 1.7 });
        if (i % 3 === 0) embers(c, { x: fx2, z: fz, y: 0.3 }, 1, { speed: [0, 0.3], up: [0.8, 1.6] });
        if (i % 5 === 0) c.vfx.burst({ x: fx2, z: fz, y: 0.5, n: 1, speed: [0, 0.2], up: [0.4, 0.8], life: [0.8, 1.2], size: [4, 7], colors: [SMOKE, SMOKE2], kind: 'smoke', additive: false, drag: 1 });
      }, 0.2);
      // debris + sparks + smoke
      c.vfx.burst({ x, z, y: 0.4, n: 22, speed: [1.5, 4.5], up: [2, 6], life: [0.6, 1.1], size: [1, 3], colors: [hexc('#5a3a2a'), hexc('#3a2418'), SMOKE2], kind: 'shard', gravity: 11, additive: false, radius: 0.4 });
      c.vfx.burst({ x, z, y: 0.5, n: 28, speed: [2.5, 6], up: [0, 4], life: [0.25, 0.55], size: [1, 2], colors: [F5, F4, F3], kind: 'spark', gravity: 6, inten: 1.7, radius: 0.3 });
      embers(c, { x, z, y: 0.6 }, 16, { speed: [0.8, 2.2], up: [1.5, 3.5], radius: 0.8, life: [0.7, 1.3] });
      puff(c, x, z, 14, [0.38, 0.3, 0.28], [6, 12], { y: 0.5, speed: [1, 2.8], up: [0.5, 1.4], radius: 0.6, life: [0.7, 1.3] });
      c.vfx.light({ x, z: z + 0.8, y: 0.6, col: F3, r: R + 2.5, i: E.lerp(0.7, 0), life: 0.6 });
      c.vfx.light({ x, z: z + 0.3, y: 0.4, col: F2, r: R + 0.5, i: 0.5, flicker: 0.6, life: dur, delay: 0.3 });
      c.sound('boom', 1.0, 0.6);
      c.sound('quake', 0.8, 0.9);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 3 + e.u) - 0.5) * 0.25 };
    if (e.tag === 'burn') {
      c.vfx.shape({ kind: Kind.Flame, x: at.x, z: at.z, y: at.y - 0.2, w: 8, h: 13, col: F4, col2: F2, alpha: E.fadeOut(0.4), life: 0.3, inten: 1.0, e3: e.t });
      return true;
    }
    if (e.dtype === 'magic') {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(14, 3, E.out), col: F5, col2: F3, life: 0.12, inten: 1.4, depthBias: 220 });
      embers(c, at, 3);
      return true;
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 22 : 11, 3, E.out), col: F5, col2: F3, life: 0.1, inten: 1.5, depthBias: 220 });
    c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: e.crit ? 8 : 3, speed: [1, 2.6], up: [0, 1.8], life: [0.15, 0.3], size: [1, 2], colors: [F5, F4, F3], kind: 'spark', gravity: 4, inten: 1.6 });
    if (e.crit) {
      c.vfx.shape({ kind: Kind.Flame, x: at.x, z: at.z + 0.02, y: at.y, w: 14, h: 22, col: F4, col2: F2, alpha: E.fadeOut(0.3), life: 0.3, inten: 1.1, e3: e.t });
      c.dir.hitstop(0.04);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.5, 1.1);
    } else c.sound('hit', 0.25, 1.1 + h1(e.t) * 0.3);
    return true;
  },

  idle(c, uid, dt) {
    // Kindling: embers from the flame hair, now and then
    const acc = (emberT.get(uid) ?? 0) + dt;
    if (acc < 0.22) { emberT.set(uid, acc); return; }
    emberT.set(uid, 0);
    const useTip = h1(c.time * 13 + uid) > 0.6;
    const q = useTip ? c.point(uid, 'tip') : c.point(uid, 'head');
    if (!q) return;
    c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y + (useTip ? 0 : 0.1), n: 1, speed: [0, 0.25], up: [0.5, 1.1], life: [0.4, 0.8], size: [1, 1], colors: [F5, F4, F3, F2], kind: 'ember', radius: 0.12, inten: 1.6 });
  },
};

const emberT = new Map<number, number>();

void mixc;
void WHITE;

export default fx;
