/**
 * Vesper Duskwing, moth huntress. Dusk violet, moon gold and powder dust: a
 * spinning crescent glaive that boomerangs home, Moth Dust gathers as
 * glittering motes until it blooms into poison, Ricochet ricochets a gold
 * glaive between four foes, and Eclipse Dive turns the sky to an eclipse as
 * she drops out of it.
 */
import type { HeroFx, ProjDraw } from '../api';
import type { FxOut } from '../../vfx';
import { DT } from '../../../sim/battle';
import { Kind, E, hexc, WHITE, PPU, type C3, type FxCtx, chest, pt, shape, quad, debris, dust as dustPuff, later } from './_kitA';
import { ring, lerpP } from './_kitB';

const MOTH: C3 = hexc('#d8a8ff');
const MOTH2: C3 = hexc('#6a3aa8');
const GOLD: C3 = hexc('#ffcf6a');
const GOLD2: C3 = hexc('#c8802a');
const DUST: C3 = hexc('#f0e0b0');
const VENOM: C3 = hexc('#b8f06a');
const DARK: C3 = hexc('#1a1030');

/** the crescent glaive spinning in flight */
export function glaive(out: FxOut, x: number, z: number, y: number, t: number, s = 1, a = 1) {
  const r = t * 28;
  quad(out, 'add', Kind.Glow, x, z, y, 20 * s, 20 * s, GOLD, MOTH2, { a: a * 0.7, p1: 1.5, inten: 0.6 });
  quad(out, 'add', Kind.Slash, x, z + 0.01, y, 16 * s, 16 * s, WHITE, GOLD, { a, rot: r, p1: 1, p2: 2.6, e0: 0.4, inten: 1.7 });
  quad(out, 'add', Kind.Slash, x, z + 0.01, y, 16 * s, 16 * s, WHITE, GOLD, { a, rot: r + Math.PI, p1: 1, p2: 2.6, e0: 0.4, inten: 1.7 });
}

function motes(c: FxCtx, x: number, z: number, y: number, n: number, r = 0.15) {
  c.vfx.burst({ x, z, y, n, speed: [0.1, 0.6], up: [-0.2, 0.4], life: [0.5, 1.0], size: [1, 1], colors: [WHITE, DUST, MOTH], kind: 'star', drag: 1.5, radius: r, inten: 1.4 });
}

const trailGlaive = (s: number): ProjDraw => ({
  arc: 0.05,
  fly(c, p, dt, out) {
    glaive(out, p.x, p.z + 0.02, p.y, c.time + p.id, s);
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.03) { p.mem.tr = 0; motes(c, p.x, p.z, p.y, 1, 0.03); }
  },
  land(c, p) {
    shape(c, { kind: Kind.Sparkle, layer: 'add', x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(16 * s, 2, E.out), col: WHITE, col2: GOLD, life: 0.14, inten: 1.6 });
    motes(c, p.x, p.z, p.y, 3);
    // the glaive arcs back to her hand
    const src = p.src;
    const from = { x: p.x, z: p.z, y: p.y };
    let t = 0;
    const life = 0.28;
    c.vfx.run({
      life,
      update: (dt) => { t += dt; },
      draw: (out) => {
        const h = pt(c, src, 'handR') ?? chest(c, src);
        if (!h) return;
        const k = E.inOut(Math.min(1, t / life));
        const q = lerpP(from, h, k);
        glaive(out, q.x, q.z + 0.02, q.y + Math.sin(Math.PI * k) * 0.3, c.time + p.id, s * 0.9, 1 - k * 0.3);
      },
    });
    c.sound('slash', 0.25, 1.5);
  },
});
const glaiveP = trailGlaive(1);
const glaiveBig: ProjDraw = { ...trailGlaive(1.5), land(c, p) { shape(c, { kind: Kind.Sparkle, layer: 'add', x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(28, 2, E.out), col: WHITE, col2: GOLD, life: 0.16, inten: 1.8 }); motes(c, p.x, p.z, p.y, 6); c.sound('slash', 0.4, 1.2); } };

const fx: HeroFx = {
  projectiles: { glaive: glaiveP, glaiveBig },

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    if (e.slot === 'cast') {
      const g = pt(c, e.u, 'glaive') ?? pt(c, e.u, 'tip');
      if (g) shape(c, { kind: Kind.Glow, layer: 'add', x: g.x, z: g.z + 0.03, y: g.y, w: E.lerp(6, 30, E.in), col: GOLD, col2: MOTH2, life: wind, inten: 1 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.9, n: 8, speed: [0.2, 0.6], up: [0, 0.4], life: [0.4, 0.7], size: [1, 1], colors: [WHITE, DUST, MOTH], kind: 'star', radius: 0.4, inten: 1.3 });
      c.sound('charge', 0.25, 1.6);
      return;
    }
    // the wings beat: a gust of dust, then she rises (the eclipse falls over the field)
    const p = c.pos(e.u);
    if (!p) return;
    dustPuff(c, p.x, p.z, 10, { radius: 0.4, speed: [1, 2.4] });
    motes(c, p.x, p.z, 0.8, 16, 0.5);
    c.dir.sky([0.16, 0.08, 0.26], [0.42, 0.2, 0.38], [0.3, 0.22, 0.4], 0.55, wind * 0.8, 0.9, 0.7);
    c.dir.darken(0.4, wind * 0.8, 0.9, 0.6);
    c.sound('whoosh', 0.5, 0.7);
  },

  fx: {
    dustBloom(c, e) {
      const t = chest(c, e.target), g = c.pos(e.target);
      if (!t || !g) return;
      shape(c, { kind: Kind.Smoke, layer: 'fx', x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(16, 50, E.out), col: VENOM, col2: MOTH2, alpha: E.fadeOut(0.3), life: 0.7, inten: 0.8, e3: e.t });
      c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 14, speed: [0.5, 1.6], up: [0.2, 1], life: [0.5, 0.9], size: [1, 2], colors: [WHITE, VENOM, MOTH], kind: 'star', drag: 2, radius: 0.2, inten: 1.5 });
      ring(c, g.x, g.z, VENOM, MOTH2, 50, 0.35, { thick: 0.2 });
      c.sound('spell', 0.3, 1.5);
    },

    ricochet(c, e) {
      const a = chest(c, e.u), b = chest(c, e.target);
      if (!a || !b) return;
      const life = 4 / 30;
      let t = 0;
      c.vfx.run({
        life: life + 0.02,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const k = Math.min(1, t / life);
          const q = lerpP(a, chest(c, e.target) ?? b, k);
          glaive(out, q.x, q.z + 0.03, q.y + Math.sin(Math.PI * k) * 0.25, c.time, 1.5);
        },
      });
      later(c, life, () => {
        const q = chest(c, e.target);
        if (!q) return;
        shape(c, { kind: Kind.Sparkle, layer: 'add', x: q.x, z: q.z + 0.03, y: q.y, w: E.lerp(26, 2, E.out), col: WHITE, col2: GOLD, life: 0.16, inten: 1.8 });
        motes(c, q.x, q.z, q.y, 5);
        c.sound('slash', 0.35, 1.3 + (e.data.i ?? 0) * 0.08);
      });
    },

    glaiveReturn(c, e) {
      const a = chest(c, e.target);
      if (!a) return;
      const from = { ...a };
      let t = 0;
      const life = 0.35;
      c.vfx.run({
        life,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const h = pt(c, e.u, 'handR') ?? chest(c, e.u);
          if (!h) return;
          const k = E.inOut(Math.min(1, t / life));
          const q = lerpP(from, h, k);
          glaive(out, q.x, q.z + 0.02, q.y + Math.sin(Math.PI * k) * 0.4, c.time, 1.3, 1 - k * 0.4);
        },
      });
    },

    eclipseRise(c, e) {
      // an eclipse ring opens over the landing point
      let t = 0;
      const life = 1.4;
      c.vfx.run({
        life,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const k = t / life, a = k < 0.2 ? k / 0.2 : k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
          quad(out, 'add', Kind.Ring, e.x, e.z - 0.3, 3.2, 70, 70, GOLD, GOLD2, { a, p1: 2.2, p2: 0.35, inten: 1.4 });
          // the eclipsed sun: a flat dark disc with a thin bright limb (the shaded orb's highlights read as two eyes)
          quad(out, 'fx', Kind.Disc, e.x, e.z - 0.3, 3.2, 54, 54, DARK, MOTH2, { a: a * 0.95, p1: 1, inten: 1 });
          quad(out, 'add', Kind.Glow, e.x, e.z - 0.3, 3.2, 140, 140, MOTH, MOTH2, { a: a * 0.35, p1: 1.6, inten: 0.45 });
        },
      });
      shape(c, { kind: Kind.Ring, layer: 'add', flat: true, x: e.x, z: e.z, y: 0.02, w: E.lerp(140, 70, E.in), p1: 1.2, col: GOLD, col2: MOTH2, alpha: E.fadeInOut(0.2, 0.9), life: 0.75, inten: 1.0 });
      c.sound('dark', 0.4, 1.2);
    },

    eclipseDive(c, e) {
      const x = e.x, z = e.z, R = (e.data.r ?? 1.5) * PPU * 1.3;
      c.dir.shake(4, 0.25);
      c.dir.hitstop(0.07);
      c.dir.shock(x, z, 0.9, 7, 0.5);
      c.dir.flash([0.85, 0.7, 1], 0.14, 0.1);
      ring(c, x, z, GOLD, GOLD2, R * 2.2, 0.45, { thick: 0.2, inten: 1.5 });
      ring(c, x, z, MOTH, MOTH2, R * 1.7, 0.6, { thick: 0.14, delay: 0.06 });
      shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0.01, w: R * 1.2, col: DARK, col2: MOTH2, alpha: E.fadeOut(0.5), life: 2.4, p1: 0.6, e3: x * 5 + z });
      // a column of dusk light and a storm of wing dust
      // the column of dusk light stays violet: a white pillar plus the flash blew the whole fight out
      shape(c, { kind: Kind.Beam, layer: 'add', x, z: z + 0.02, y: 2.5, w: 140, h: E.lerp(26, 2, E.in), rot: Math.PI / 2, col: MOTH, col2: MOTH2, p2: 0.5, life: 0.3, inten: 1.1 });
      motes(c, x, z, 0.5, 22, 0.8);
      c.vfx.burst({ x, z, y: 0.3, n: 18, speed: [1.5, 4], up: [1, 3], life: [0.3, 0.6], size: [1, 2], colors: [GOLD, GOLD2, MOTH], kind: 'spark', gravity: 6, inten: 1.25 });
      debris(c, x, z, 0.1, ['rockA', 'rockB', 'rockC'], 6, { speed: [1.2, 3], up: [2, 4.5] });
      c.vfx.light({ x, z, y: 1, col: MOTH, r: 3.2, i: E.lerp(0.5, 0, E.out), life: 0.6 });
      c.sound('boom', 0.6, 0.8);
      c.sound('quake', 0.4, 1.0);
    },
  },

  hit(c, e) {
    if (e.tag === 'poison') {
      const t = chest(c, e.u);
      if (t) c.vfx.burst({ x: t.x, z: t.z, y: t.y + 0.2, n: 2, speed: [0.1, 0.3], up: [0.3, 0.6], life: [0.4, 0.6], size: [1, 2], colors: [VENOM, MOTH2], kind: 'glow', inten: 1.2, radius: 0.15 });
      return true;
    }
    return false;
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.35) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.point(uid, 'chest');
    if (q) motes(c, q.x, q.z - 0.05, q.y + 0.1, 1, 0.25);
  },
};

const glow = new Map<number, number>();

export default fx;
