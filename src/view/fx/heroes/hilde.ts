/**
 * Hilde Boomhammer. Brass, black powder and orange muzzle fire: a booming
 * blunderbuss with a smoke ring and splash of shot, Steady Footing drives her
 * boots into the stone, Grapeshot is a fan of hot pellets that skids her back,
 * and Big Bertha lobs three smoking shells that land as fireballs.
 */
import type { HeroFx, ProjDraw } from '../api';
import { DT } from '../../../sim/battle';
import { Kind, E, hexc, mixc, WHITE, PPU, type C3, type FxCtx, chest, pt, shape, quad, debris, dust, later } from './_kitA';
import { ring, puff, h1 } from './_kitB';

const FIRE: C3 = hexc('#ffc04a');
const FIRE2: C3 = hexc('#c8582a');
const HOT: C3 = hexc('#fff4c0');
const BRASS: C3 = hexc('#e0b05a');
const SMOKE: C3 = hexc('#8a8278');
const SOOT: C3 = hexc('#3a3430');

function muzzle(c: FxCtx, uid: number, big: number) {
  const m = pt(c, uid, 'tip') ?? chest(c, uid);
  const s = chest(c, uid);
  if (!m || !s) return;
  const ang = Math.atan2(-(m.y - s.y) * 0.4 + (m.z - s.z) * 0.6, m.x - s.x);
  shape(c, { kind: Kind.Glow, layer: 'add', x: m.x, z: m.z + 0.04, y: m.y, w: E.lerp(14 * big, 34 * big, E.out), col: HOT, col2: FIRE2, alpha: E.fadeOut(0.2), life: 0.12, inten: 1.3 });
  shape(c, { kind: Kind.Fan, layer: 'add', x: m.x, z: m.z + 0.04, y: m.y, w: 30 * big, h: 18 * big, rot: ang, col: HOT, col2: FIRE, alpha: E.fadeOut(0.1), life: 0.08, inten: 1.6, p1: 0.5 });
  puff(c, m.x, m.z, Math.round(3 * big), SMOKE, [3, 6], { y: m.y, speed: [0.3, 0.9], life: [0.5, 0.9], up: [0.3, 0.8] });
  c.vfx.burst({ x: m.x, z: m.z, y: m.y, n: Math.round(4 * big), speed: [1.5, 3.5], up: [0.2, 1.4], life: [0.15, 0.3], size: [1, 1], colors: [HOT, FIRE], kind: 'spark', gravity: 5, inten: 1.7 });
  c.vfx.light({ x: m.x, z: m.z, y: m.y, col: FIRE, r: 1.6 * big, i: E.lerp(0.6, 0), life: 0.12 });
}

function boom(c: FxCtx, x: number, z: number, R: number, big = 1) {
  shape(c, { kind: Kind.Glow, layer: 'add', x, z: z + 0.05, y: 0.4, w: E.lerp(20 * big, R * 1.25, E.out), col: HOT, col2: FIRE2, p1: 2, alpha: E.fadeOut(0.25), life: 0.3, inten: 0.9 });
  shape(c, { kind: Kind.Flame, layer: 'add', x, z: z + 0.05, y: 0.5, w: R * 0.6, h: E.lerp(20, R * 0.9, E.out), col: HOT, col2: FIRE2, alpha: E.fadeOut(0.3), life: 0.45, inten: 1.1, e3: x * 5 + z });
  ring(c, x, z, FIRE, FIRE2, R * 1.4, 0.35, { thick: 0.2, inten: 1.25 });
  shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0.01, w: R * 0.9, col: SOOT, col2: FIRE2, alpha: E.fadeOut(0.4), life: 2.2, p1: 0.6, e3: x * 3 + z * 7 });
  puff(c, x, z, Math.round(8 * big), SMOKE, [5, 9], { y: 0.3, speed: [0.6, 1.8], life: [0.6, 1.2], up: [0.5, 1.4], radius: 0.25 });
  c.vfx.burst({ x, z, y: 0.3, n: Math.round(14 * big), speed: [1.5, 4], up: [1.5, 4], life: [0.3, 0.7], size: [1, 2], colors: [HOT, FIRE, FIRE2], kind: 'ember', gravity: 7, inten: 1.4 });
  debris(c, x, z, 0.1, ['rockA', 'rockB', 'rockC', 'rockD'], Math.round(5 * big), { speed: [1, 2.6], up: [2, 4.5] });
  c.vfx.light({ x, z, y: 0.8, col: FIRE, r: 2.6 * big, i: E.lerp(0.6, 0, E.out), life: 0.45 });
  c.dir.shock(x, z, 0.5 * big, 6, 0.35);
}

const blunderShot: ProjDraw = {
  arc: 0.03,
  fly(c, p, dt, out) {
    // a tight cluster of hot pellets
    for (let i = 0; i < 4; i++) {
      const o = (h1(p.id * 3 + i) - 0.5) * 0.08, q = (h1(p.id * 7 + i) - 0.5) * 0.08;
      quad(out, 'add', Kind.Square, p.x + o, p.z + 0.02, p.y + q, 2, 2, HOT, FIRE, { inten: 1.7 });
    }
    quad(out, 'add', Kind.Glow, p.x, p.z + 0.01, p.y, 10, 10, FIRE, FIRE2, { p1: 1.6, inten: 0.6 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.03) { p.mem.tr = 0; c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.1], up: [0.1, 0.3], life: [0.25, 0.4], size: [2, 3], colors: [SMOKE, SOOT], kind: 'smoke', drag: 3, additive: false }); }
  },
  land(c, p) {
    shape(c, { kind: Kind.Glow, layer: 'add', x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(10, 36, E.out), col: HOT, col2: FIRE2, alpha: E.fadeOut(0.25), life: 0.18, inten: 1.2 });
    c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 7, speed: [1, 2.8], up: [0.3, 1.5], life: [0.15, 0.3], size: [1, 1], colors: [HOT, FIRE], kind: 'spark', gravity: 6, inten: 1.6 });
    const g = c.pos(p.target);
    if (g) ring(c, g.x, g.z, FIRE, FIRE2, 0.8 * PPU * 2, 0.22, { thick: 0.14, inten: 1.1 });
    c.sound('boom', 0.18, 1.6);
  },
};

const mortarShell: ProjDraw = {
  arc: 2.6,
  fly(c, p, dt, out) {
    quad(out, 'fx', Kind.Orb, p.x, p.z + 0.02, p.y, 7, 7, SOOT, hexc('#1a1614'), { inten: 1 });
    quad(out, 'add', Kind.Square, p.x - 0.03, p.z + 0.03, p.y + 0.04, 2, 2, BRASS, FIRE, { inten: 1.4 });
    // burning fuse spark and a curling smoke trail
    quad(out, 'add', Kind.Sparkle, p.x, p.z + 0.03, p.y + 0.1, 8, 8, HOT, FIRE, { inten: 1.6, rot: c.time * 20 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.025) { p.mem.tr = 0; c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.1], up: [0.1, 0.3], life: [0.5, 0.8], size: [2, 4], colors: [SMOKE, SOOT], kind: 'smoke', drag: 3, additive: false }); }
  },
};

const fx: HeroFx = {
  assets: ['/art/fx/heroesA/sheet.png', '/art/fx/heroesA/sheet.json'],
  projectiles: { blunderShot, mortarShell },

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') { later(c, wind, () => muzzle(c, e.u, 1)); return; }
    if (e.slot === 'cast') {
      // Grapeshot: the barrel glows, sparks hiss at the breech
      const m = pt(c, e.u, 'tip');
      if (m) shape(c, { kind: Kind.Glow, layer: 'add', x: m.x, z: m.z + 0.03, y: m.y, w: E.lerp(4, 24, E.in), col: HOT, col2: FIRE2, life: wind, inten: 1 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.7, n: 10, speed: [0.3, 1], up: [0.3, 1], life: [0.2, 0.4], size: [1, 1], colors: [HOT, FIRE], kind: 'spark', radius: 0.2, inten: 1.5 });
      c.sound('charge', 0.3, 0.8);
      return;
    }
    // Big Bertha: three thumps from the skyward barrel
    for (let i = 0; i < 3; i++) later(c, wind + i * 0.14, () => { muzzle(c, e.u, 1.2); c.dir.shake(1.5, 0.08); c.sound('boom', 0.4, 0.75 + i * 0.05); });
  },

  fx: {
    hildePlant(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      dust(c, p.x, p.z, 6, { radius: 0.3, speed: [0.4, 1] });
      ring(c, p.x, p.z, BRASS, FIRE2, 36, 0.3, { thick: 0.12, inten: 0.8 });
      c.sound('quake', 0.18, 1.6);
    },

    grapeshot(c, e) {
      const x = e.x, z = e.z, fx = e.data.fx, fz = e.data.fz;
      muzzle(c, e.u, 2.2);
      c.dir.shake(3, 0.18);
      c.dir.hitstop(0.05);
      // a fan of hot pellets racing out over the cone
      for (let i = 0; i < 22; i++) {
        const a = Math.atan2(fz, fx) + (h1(i * 2.7 + e.t) - 0.5) * 1.9;
        const sp = 7 + h1(i * 1.3) * 4;
        c.vfx.burst({ x: x + fx * 0.4, z: z + fz * 0.4, y: 0.6, n: 1, speed: [sp, sp], dir: a, spread: 0, up: [0, 0.4], life: [0.3, 0.38], size: [1, 2], colors: [HOT, FIRE, FIRE2], kind: 'spark', drag: 1, inten: 1.8 });
      }
      shape(c, { kind: Kind.Fan, layer: 'add', flat: true, x: x + fx * 1.6, z: z + fz * 1.6, y: 0.03, w: 3.4 * PPU * 1.1, h: 3.4 * PPU * 0.9, rot: Math.atan2(fz * 0.77, fx), col: FIRE, col2: FIRE2, alpha: E.fadeOut(0.2), life: 0.3, inten: 0.8, p1: 0.55 });
      puff(c, x + fx * 0.6, z + fz * 0.6, 10, SMOKE, [5, 9], { y: 0.5, speed: [0.8, 2.2], life: [0.6, 1.1], up: [0.2, 0.8], radius: 0.3 });
      dust(c, x - fx * 0.3, z - fz * 0.3, 6, { radius: 0.15, speed: [0.6, 1.4] });
      c.vfx.light({ x: x + fx, z: z + fz, y: 0.7, col: FIRE, r: 3, i: E.lerp(0.65, 0), life: 0.2 });
      c.sound('boom', 0.6, 0.7);
      c.sound('shoot', 0.4, 0.6);
    },

    mortarBlast(c, e) {
      boom(c, e.x, e.z, (e.data.r ?? 1.2) * PPU * 1.1, 1);
      c.dir.shake(2.5, 0.15);
      if (!e.data.i) c.dir.hitstop(0.05);
      c.sound('boom', 0.6, 0.9 - (e.data.i ?? 0) * 0.05);
      c.sound('quake', 0.25, 1.2);
    },
  },

  hit(c, e) {
    if (e.tag !== 'x:splash') return false;
    const t = chest(c, e.u);
    if (!t) return false;
    c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 3, speed: [1, 2], up: [0.3, 1], life: [0.15, 0.25], size: [1, 1], colors: [HOT, FIRE], kind: 'spark', gravity: 5, inten: 1.5 });
    return true;
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.6) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.point(uid, 'tip');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y + 0.03, n: 1, speed: [0, 0.05], up: [0.2, 0.4], life: [0.6, 1.0], size: [2, 3], colors: [mixc(SMOKE, WHITE, 0.3), SMOKE], kind: 'smoke', drag: 2, additive: false });
  },
};

const glow = new Map<number, number>();

export default fx;
