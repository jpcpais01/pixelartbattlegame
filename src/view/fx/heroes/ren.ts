/**
 * Ren, Lanternblade — Spirit.
 *  passive  Restless Soul: on his first death he becomes a pale spirit for 2.5s (blue flame body, wisps),
 *           every cut drinking life, then reforms in a pillar of lantern light
 *  attack   Spirit Cut: twin pale-blue crescents with drifting wisps
 *  ability  Spirit Draw: a full spinning iaido draw, a ring of blue flame and souls pulled back into him
 *  special  Hundred Lanterns: the field dims, paper lanterns rise all around; allies are warmed by their
 *           light, then three ghostly blades fall on the weakest foes
 */
import type { HeroFx } from '../api';
import { Kind, E, hexc, DT, chest, pt, ring, puff, repeatFx, hexR, h1, put, crescent, sAng, beam, after, type C3, type FxCtx } from './_kitB';

const B0: C3 = hexc('#f0fbff');
const B1: C3 = hexc('#9ad8ff');
const B2: C3 = hexc('#3a8aff');
const B3: C3 = hexc('#1a2a7a');
const LAMP: C3 = hexc('#ffc86a');
const LAMP2: C3 = hexc('#ff6a2a');
const PAPER: C3 = hexc('#fff0d0');

function wisps(c: FxCtx, x: number, z: number, y: number, n: number, r = 0.2) {
  c.vfx.burst({ x, z, y, n, speed: [0.1, 0.5], up: [0.4, 1], life: [0.5, 0.9], size: [1, 2], colors: [B0, B1, B2], kind: 'glow', drag: 1, swirl: 1.5, inten: 1.4, radius: r });
}

const fx: HeroFx = {
  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.12, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    if (e.slot === 'cast') {
      const h = pt(c, e.u, 'tip');
      if (h) c.vfx.shape({ kind: Kind.Glow, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(4, 18, E.in), col: B1, col2: B3, life: wind, inten: 0.8 });
      c.vfx.shape({ kind: Kind.Ring, follow: e.u, x: 0, z: 0, y: 0.04, flat: true, w: E.lerp(80, 30, E.in), p1: 1, col: B1, col2: B3, alpha: E.fadeInOut(0.6, 0.95), life: wind, inten: 0.9 });
      c.sound('charge', 0.3, 1.3);
      return;
    }
    c.dir.darken(0.35, wind, 1.1, 0.5);
    const l = pt(c, e.u, 'lantern');
    if (l) c.vfx.shape({ kind: Kind.Glow, x: l.x, z: l.z + 0.03, y: l.y, w: E.lerp(10, 60, E.in), col: LAMP, col2: LAMP2, life: wind + 0.3, alpha: E.fadeOut(0.8), inten: 0.9 });
    c.sound('holy', 0.35, 0.7);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = c.pos(e.u);
    if (!t || !s) return;
    const at = { x: t.x - (t.x - s.x) * 0.2, z: t.z + 0.02, y: t.y };
    const ang = sAng({ x: s.x, z: s.z, y: t.y }, t);
    crescent(c, at, ang + (e.variant ? -0.5 : 0.5), { r: 22, span: 1.8, thick: 0.25, col: B0, col2: B2, life: 0.16, mirror: e.variant === 1 });
    wisps(c, t.x, t.z, t.y, 2);
    c.sound('slash', 0.3, 1.2 + e.variant * 0.15);
  },

  fx: {
    renSpirit(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      const dur = e.data.dur ?? 2.5;
      c.dir.hitstop(0.05);
      c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z + 0.03, y: 1, w: E.lerp(30, 90, E.out), col: B0, col2: B2, alpha: E.fadeOut(0.2), life: 0.4, inten: 0.7 });
      ring(c, p.x, p.z, B1, B3, 90, 0.5, { thick: 0.15 });
      // spirit flame wrapped around his body for the duration
      c.vfx.shape({ kind: Kind.Flame, layer: 'add', follow: e.u, x: 0, z: 0.03, y: 0.85, w: 34, h: 60, col: B1, col2: B3, alpha: E.fadeInOut(0.1, 0.85), life: dur, inten: 0.7, e3: 3 });
      repeatFx(c, dur, 0.06, () => { const q = c.pos(e.u); if (q) wisps(c, q.x, q.z, 0.6, 1, 0.3); });
      c.sound('dark', 0.5, 1.2);
      c.sound('holy', 0.3, 1.6);
    },

    renReform(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z + 0.02, y: 2, w: 120, h: E.lerp(30, 2, E.in), rot: Math.PI / 2, col: PAPER, col2: LAMP, p2: 0.5, life: 0.4, inten: 1.0 });
      ring(c, p.x, p.z, LAMP, LAMP2, 80, 0.4, { thick: 0.15 });
      c.vfx.burst({ x: p.x, z: p.z, y: 0.6, n: 14, speed: [0.5, 2], up: [1, 3], life: [0.4, 0.8], size: [1, 2], colors: [PAPER, LAMP, B1], kind: 'spark', inten: 1.5 });
      c.sound('holy', 0.5, 1.0);
      c.sound('powerup', 0.3, 1.2);
    },

    spiritDraw(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 1.2) * 60;
      c.dir.hitstop(0.04);
      c.dir.shake(2, 0.15);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        crescent(c, { x: x + Math.cos(a) * 0.5, z: z + Math.sin(a) * 0.4, y: 0.8 }, a + Math.PI / 2, { r: 34, span: 2.2, thick: 0.22, col: B0, col2: B2, life: 0.22, delay: i * 0.03 });
      }
      ring(c, x, z, B1, B3, R * 1.4, 0.4, { thick: 0.22, inten: 1.2 });
      c.vfx.shape({ kind: Kind.Vortex, flat: true, x, z, y: 0.04, w: E.lerp(R, R * 1.4, E.out), rot: (k) => k * 20, p1: 3, p2: 0.5, col: B1, col2: B3, alpha: E.fadeOut(0.4), life: 0.5, inten: 1.0 });
      // souls drawn back in
      after(c, 0.15, () => {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          c.vfx.burst({ x: x + Math.cos(a) * 1.3, z: z + Math.sin(a) * 1.0, y: 0.8, n: 1, speed: [3, 3], dir: a + Math.PI, spread: 0, up: [0, 0], life: [0.4, 0.4], size: [2, 2], colors: [B0, B1], kind: 'glow', inten: 1.6 });
        }
      });
      c.sound('slash', 0.6, 0.8);
      c.sound('dark', 0.3, 1.5);
    },

    hundredLanterns(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      const dur = e.data.dur ?? 1.4;
      // a field of lanterns rising across the whole board
      for (let i = 0; i < 22; i++) {
        const x = -4.3 + h1(i * 3.7 + e.t) * 8.6, z = -4.5 + h1(i * 5.1 + e.t) * 9;
        const d = h1(i * 1.3) * 0.5;
        let t = -d;
        c.vfx.run({
          life: dur + 1.2 + d,
          update: (dt) => { t += dt; },
          draw: (out) => {
            if (t < 0) return;
            const k = t / (dur + 1.2);
            const a = Math.min(1, t / 0.3) * (k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1);
            const y = 0.3 + t * 0.9 + Math.sin(t * 2 + i) * 0.05;
            put(out, 'fx', Kind.Square, x, z, y, 6, 8, PAPER, LAMP, { a, inten: 1.0, bias: 200 });
            put(out, 'add', Kind.Glow, x, z, y, 24, 24, LAMP, LAMP2, { p1: 1.6, a: a * 0.7, inten: 0.6, bias: 199 });
          },
        });
      }
      c.vfx.light({ x: p.x, z: p.z, y: 1, col: LAMP, r: 6, i: E.lerp(0.5, 0), life: dur + 1 });
      c.sound('holy', 0.5, 0.9);
      repeatFx(c, dur, 0.35, (i) => c.sound('chime', 0.2, 0.8 + i * 0.1));
    },

    lanternMend(c, e) {
      const t = chest(c, e.target), p = c.pos(e.target);
      if (!t || !p) return;
      c.vfx.shape({ kind: Kind.Glow, follow: e.target, x: 0, z: 0.03, y: t.y - p.y, w: E.lerp(20, 50, E.out), col: LAMP, col2: LAMP2, alpha: E.fadeOut(0.4), life: 0.7, inten: 0.5 });
      c.vfx.burst({ x: p.x, z: p.z, y: 0.2, n: 4, speed: [0, 0.3], up: [0.6, 1.2], life: [0.5, 0.8], size: [1, 2], colors: [PAPER, LAMP], kind: 'glow', inten: 1.3, radius: 0.3 });
    },

    lanternCut(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      const top = { x: t.x + 0.4, z: t.z, y: t.y + 2.6 }, bot = { x: t.x - 0.3, z: t.z, y: t.y - 0.5 };
      beam(c, top, bot, { col: B0, col2: B2, h: E.lerp(14, 1, E.in), life: 0.28, inten: 2 });
      crescent(c, { x: t.x, z: t.z + 0.04, y: t.y }, -1.0 + (e.data.i ?? 0) * 0.6, { r: 30, span: 2.0, thick: 0.25, col: B0, col2: B2, life: 0.22 });
      wisps(c, t.x, t.z, t.y, 6, 0.3);
      puff(c, t.x, t.z, 3, [0.7, 0.8, 0.95], [3, 6], { y: t.y });
      c.dir.hitstop(0.03);
      c.dir.shake(1.8, 0.1);
      c.sound('slash', 0.55, 0.9 + (e.data.i ?? 0) * 0.1);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t || e.dtype !== 'phys') return false;
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 22 : 12, 2, E.out), col: B0, col2: B1, life: 0.12, inten: 1.5, depthBias: 220 });
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.45 : 0.2, 1.3 + h1(e.t) * 0.2);
    return true;
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.4) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.point(uid, 'lantern');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.1], up: [0.3, 0.6], life: [0.4, 0.7], size: [1, 1], colors: [LAMP, PAPER], kind: 'glow', inten: 1.3, drag: 1 });
  },
};

const glow = new Map<number, number>();

export default fx;
