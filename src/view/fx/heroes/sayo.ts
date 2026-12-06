/**
 * Sayo Ninefold, fox ronin. Pale cream steel with blue foxfire: fast
 * crescents and a full spinning cut every third swing, paper talismans that
 * burn away when they catch a blow, Foxfire Draw leaves a long blue flame
 * line through the foe, and Kitsune Bloom opens nine foxfire wisps that hunt.
 */
import type { HeroFx, ProjDraw } from '../api';
import { DT } from '../../../sim/battle';
import { Kind, E, hexc, WHITE, type C3, type FxCtx, type P3, chest, pt, sang, shape, quad, later } from './_kitA';
import { ring, crescent, beam, h1, repeatFx } from './_kitB';

const FOX: C3 = hexc('#bfe8ff');
const FOX2: C3 = hexc('#3a8aff');
const DEEP: C3 = hexc('#1a2a7a');
const CREAM: C3 = hexc('#fff4dc');
const PAPER: C3 = hexc('#fff0d0');
const SEAL: C3 = hexc('#e8402a');

const swing = new Map<number, number>();

function foxfire(c: FxCtx, x: number, z: number, y: number, n: number, r = 0.15) {
  c.vfx.burst({ x, z, y, n, speed: [0.1, 0.5], up: [0.5, 1.1], life: [0.35, 0.7], size: [1, 2], colors: [WHITE, FOX, FOX2], kind: 'glow', drag: 1, swirl: 1.2, inten: 1.5, radius: r });
}

const foxWisp: ProjDraw = {
  arc: 0.6,
  fly(c, p, dt, out) {
    const fl = 0.85 + 0.15 * Math.sin(c.time * 30 + p.id);
    quad(out, 'add', Kind.Flame, p.x, p.z + 0.02, p.y + 0.03, 9, 13, WHITE, FOX2, { inten: 1.5 * fl, e3: p.id, rot: p.ang + Math.PI / 2 });
    quad(out, 'add', Kind.Glow, p.x, p.z + 0.01, p.y, 18, 18, FOX, DEEP, { p1: 1.5, inten: 0.6 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.025) { p.mem.tr = 0; foxfire(c, p.x, p.z, p.y, 1, 0.02); }
  },
  land(c, p) {
    shape(c, { kind: Kind.Glow, layer: 'add', x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(10, 30, E.out), col: WHITE, col2: FOX2, alpha: E.fadeOut(0.3), life: 0.22, inten: 1.2 });
    foxfire(c, p.x, p.z, p.y, 5, 0.1);
    c.sound('fire', 0.2, 1.7 + h1(p.id) * 0.2);
  },
};

const fx: HeroFx = {
  projectiles: { foxWisp },

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    const tip = pt(c, e.u, 'tip');
    if (e.slot === 'cast') {
      // the blade drinks foxfire before the draw
      if (tip) shape(c, { kind: Kind.Glow, layer: 'add', x: tip.x, z: tip.z + 0.02, y: tip.y, w: E.lerp(4, 20, E.in), col: FOX, col2: DEEP, life: wind, inten: 0.9 });
      shape(c, { kind: Kind.Ring, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(70, 24, E.in), p1: 1, col: FOX, col2: DEEP, alpha: E.fadeInOut(0.5, 0.95), life: wind, inten: 0.9 });
      c.sound('charge', 0.25, 1.5);
      return;
    }
    // Kitsune Bloom: nine tails of flame fan out behind her
    const p = c.pos(e.u);
    if (!p) return;
    c.dir.darken(0.3, wind, 0.8, 0.5);
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (0.15 + (0.7 * i) / 8);
      shape(c, { kind: Kind.Flame, layer: 'add', follow: e.u, x: Math.cos(a) * 0.35, z: -0.05, y: 0.6 + Math.sin(a) * 0.5, w: 10, h: E.lerp(6, 30, E.outBack), rot: a - Math.PI / 2, col: WHITE, col2: FOX2, alpha: E.fadeInOut(0.2, 0.85), life: wind + 0.35, delay: i * 0.03, inten: 1.3, e3: i });
    }
    c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1, col: FOX, r: 3, i: E.lerp(0.1, 0.6, E.in), life: wind + 0.4 });
    c.sound('holy', 0.35, 1.4);
    c.sound('fire', 0.35, 1.0);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = chest(c, e.u);
    if (!t || !s) return;
    if (e.variant === 1) {
      // the full spinning cut: a ring of steel and foxfire around her
      const p = c.pos(e.u);
      if (!p) return;
      shape(c, { kind: Kind.Vortex, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.3, w: E.lerp(40, 110, E.out), rot: (k) => k * 18, p1: 3, p2: 0.5, col: FOX, col2: DEEP, alpha: E.fadeOut(0.3), life: 0.3, inten: 1.1 });
      for (let i = 0; i < 3; i++) crescent(c, { x: p.x + Math.cos(i * 2.1) * 0.45, z: p.z + Math.sin(i * 2.1) * 0.3 + 0.03, y: 0.7 }, i * 2.1 + Math.PI / 2, { r: 30, span: 2.3, thick: 0.22, col: CREAM, col2: FOX2, life: 0.2, delay: i * 0.03 });
      ring(c, p.x, p.z, FOX, DEEP, 110, 0.3, { thick: 0.15 });
      foxfire(c, p.x, p.z, 0.6, 6, 0.5);
      c.sound('slash', 0.5, 0.85);
      c.sound('whoosh', 0.35, 1.2);
      return;
    }
    const n = (swing.get(e.u) ?? 0) + 1;
    swing.set(e.u, n);
    const ang = sang(s, t);
    const at = { x: t.x - (t.x - s.x) * 0.2, z: t.z + 0.03, y: t.y };
    crescent(c, at, ang + (n % 2 ? 0.55 : -0.55), { r: 22, span: 1.9, thick: 0.24, col: CREAM, col2: FOX2, life: 0.15, mirror: n % 2 === 0 });
    foxfire(c, t.x, t.z, t.y, 2);
    c.sound('slash', 0.32, 1.2 + (n % 3) * 0.08);
  },

  fx: {
    talisman(c, e) {
      // a paper talisman snaps up in front of her and burns away in blue fire
      const s = chest(c, e.u);
      if (!s) return;
      const f = c.facing(e.u);
      let t = 0;
      const life = 0.6;
      c.vfx.run({
        life,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const q = chest(c, e.u);
          if (!q) return;
          const k = t / life;
          const burn = Math.max(0, (k - 0.3) / 0.7);
          const x = q.x + f.fx * 0.35, z = q.z + f.fz * 0.35 + 0.06, y = q.y + 0.1 + k * 0.2;
          const h = 18 * (1 - burn);
          if (h >= 1) {
            quad(out, 'fx', Kind.Square, x, z, y + (18 - h) / 90, 9, h, PAPER, PAPER, { inten: 1.1, rot: Math.sin(t * 20) * 0.1 });
            quad(out, 'fx', Kind.Square, x, z + 0.01, y + 0.04, 3, 5, SEAL, SEAL, { inten: 1.2, a: 1 - burn });
          }
          quad(out, 'add', Kind.Flame, x, z + 0.02, y - 0.1 + (1 - burn) * 0.1, 12, 10 + burn * 14, WHITE, FOX2, { a: burn > 0 ? 1 - burn * 0.6 : 0, inten: 1.4, e3: e.t });
        },
      });
      later(c, 0, () => { c.dir.hitstop(0.05); foxfire(c, s.x + f.fx * 0.35, s.z + f.fz * 0.35, s.y, 8, 0.1); });
      shape(c, { kind: Kind.Shock, layer: 'add', x: s.x + f.fx * 0.35, z: s.z + f.fz * 0.35 + 0.06, y: s.y, w: E.lerp(10, 40, E.out), p1: 0.3, p2: E.lerp(0, 1, E.in), col: WHITE, col2: FOX2, life: 0.2, inten: 1.4 });
      c.sound('shield', 0.4, 1.5);
      c.sound('fire', 0.25, 1.8);
    },

    foxSpin() {},

    foxfireDraw(c, e) {
      const a: P3 = { x: e.x, z: e.z, y: 0.7 }, b: P3 = { x: e.data.tx, z: e.data.tz, y: 0.7 };
      c.dir.hitstop(0.06);
      c.dir.shake(2, 0.12);
      beam(c, a, b, { col: WHITE, col2: FOX, h: E.lerp(10, 1, E.in), life: 0.3, inten: 2, noise: 0.3 });
      beam(c, a, b, { col: FOX, col2: DEEP, h: E.lerp(24, 4, E.in), life: 0.5, inten: 1, noise: 0.7 });
      // a line of foxfire left burning on the ground
      const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(3, Math.round(L / 0.3));
      for (let i = 0; i <= n; i++) {
        const k = i / n, x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
        shape(c, { kind: Kind.Flame, layer: 'add', x, z: z + 0.02, y: 0.12, w: 10, h: E.lerp(4, 18, E.outBack), col: WHITE, col2: FOX2, alpha: E.fadeOut(0.4), life: 0.7 + h1(i) * 0.3, delay: k * 0.12, inten: 1.2, e3: i * 3 });
      }
      later(c, 0.2, () => crescent(c, { x: b.x, z: b.z + 0.03, y: 0.8 }, Math.atan2(-(b.z - a.z) * 0.77, b.x - a.x) + 0.6, { r: 40, span: 2.4, thick: 0.28, col: CREAM, col2: FOX2, life: 0.2 }));
      c.sound('slash', 0.6, 0.7);
      c.sound('whoosh', 0.5, 1.4);
    },

    kitsuneBloom(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      ring(c, p.x, p.z, WHITE, FOX2, 160, 0.5, { thick: 0.15, inten: 1.6 });
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.02, w: E.lerp(40, 140, E.out), p1: 0.4, p2: 9, col: FOX, col2: DEEP, alpha: E.fadeInOut(0.1, 0.7), life: 1.4, inten: 0.9 });
      // nine wisps orbit before they hunt
      let t = 0;
      c.vfx.run({
        life: 0.55,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const q = c.pos(e.u);
          if (!q) return;
          for (let i = 0; i < 9; i++) {
            if (t > 0.27 + i * 0.1) continue;
            const a = (i / 9) * Math.PI * 2 + t * 6;
            const r = 0.55 * E.out(Math.min(1, t / 0.2));
            quad(out, 'add', Kind.Flame, q.x + Math.cos(a) * r, q.z + Math.sin(a) * r * 0.7, 1.0 + Math.sin(a * 2) * 0.1, 8, 12, WHITE, FOX2, { inten: 1.4, e3: i });
          }
        },
      });
      repeatFx(c, 0.9, 0.1, () => foxfire(c, p.x, p.z, 0.8, 1, 0.5));
    },
  },

  hit(c, e) {
    if (e.dtype !== 'phys' || e.tag === 'burn') return false;
    const t = chest(c, e.u);
    if (!t) return false;
    shape(c, { kind: Kind.Sparkle, layer: 'add', x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 22 : 12, 2, E.out), col: WHITE, col2: FOX, life: 0.12, inten: 1.5, depthBias: 220 });
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.45 : 0.2, 1.3 + h1(e.t) * 0.2);
    return true;
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.5) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.point(uid, 'tip');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.1], up: [0.3, 0.6], life: [0.3, 0.5], size: [1, 1], colors: [FOX, FOX2], kind: 'glow', inten: 1.3, drag: 1 });
  },
};

const glow = new Map<number, number>();

export default fx;
