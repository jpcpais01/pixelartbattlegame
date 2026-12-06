/**
 * Tobin, Shellward — Tide.
 *  passive  Barnacle Shell: every 6th hit taken, the shell glows sea-green, sheds droplets and seals with a
 *           rising ring of bubbles
 *  attack   Shell Bash: a short spray of foam where the pearl staff lands
 *  ability  Spring Shell: he slams down; a ring of water bursts from his feet, foam waves roll outward and
 *           bubble shields pop onto nearby allies
 *  special  Tidepool Sanctuary: a shimmering pool spreads around him for 4s (caustic light, ripples,
 *           rising bubbles), chilling enemies with spray and mending allies
 */
import type { HeroFx } from '../api';
import { Kind, E, hexc, mixc, DT, chest, pt, ring, pool, puff, repeatFx, hexR, h1, put, crescent, sAng, type C3, type FxCtx } from './_kitB';

const S0: C3 = hexc('#f0fffc');
const S1: C3 = hexc('#8ff0e0');
const S2: C3 = hexc('#2ab0b8');
const S3: C3 = hexc('#0d5a78');
const PEARL: C3 = hexc('#fff2f8');
const FOAM: C3 = [0.86, 0.95, 0.97];

function spray(c: FxCtx, x: number, z: number, y: number, n: number, sp: [number, number] = [1, 2.4]) {
  c.vfx.burst({ x, z, y, n, speed: sp, up: [0.8, 2.4], life: [0.25, 0.5], size: [1, 2], colors: [S0, S1, S2], kind: 'square', gravity: 7, inten: 1.2 });
}
function bubbles(c: FxCtx, x: number, z: number, n: number, r: number, o: { y?: number; delay?: number } = {}) {
  c.vfx.burst({ x, z, y: o.y ?? 0.1, n, speed: [0, 0.3], up: [0.5, 1.3], life: [0.5, 0.9], size: [1, 2], colors: [S0, S1], kind: 'glow', drag: 1, inten: 1.1, radius: r, delay: o.delay });
}

const fx: HeroFx = {
  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      const h = pt(c, e.u, 'tip');
      if (h) c.vfx.shape({ kind: Kind.Glow, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(4, 12, E.in), col: PEARL, col2: S2, life: wind, inten: 0.6 });
      return;
    }
    if (e.slot === 'cast') {
      pool(c, p.x, p.z, S1, S3, E.lerp(20, 80, E.in), wind + 0.1, { alpha: E.fadeInOut(0.3, 0.8), inten: 0.6 });
      repeatFx(c, wind, 0.05, () => bubbles(c, p.x, p.z, 1, 0.6));
      c.sound('charge', 0.3, 1.2);
      return;
    }
    // special: water wells up from the ground and swirls around him
    ring(c, p.x, p.z, S1, S3, 110, wind, { thick: 0.12, inten: 0.8, from: 0.2 });
    pool(c, p.x, p.z, S1, S3, E.lerp(30, 110, E.out), wind, { alpha: E.fadeInOut(0.3, 0.8), inten: 0.5 });
    repeatFx(c, wind, 0.04, () => bubbles(c, p.x, p.z, 2, 1.0));
    const h = pt(c, e.u, 'tip');
    if (h) c.vfx.shape({ kind: Kind.Orb, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(4, 16, E.outBack), col: PEARL, col2: S1, life: wind, inten: 1.2 });
    c.sound('ice', 0.3, 0.6);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = c.pos(e.u);
    if (!t || !s) return;
    const at = { x: t.x - (t.x - s.x) * 0.25, z: t.z + 0.02, y: t.y - 0.1 };
    crescent(c, at, sAng({ x: s.x, z: s.z, y: t.y }, t) + 0.5, { r: 16, span: 1.4, thick: 0.35, col: S0, col2: S2, life: 0.16 });
    spray(c, t.x, t.z, t.y, 5);
    c.sound('hit', 0.28, 0.9 + h1(e.t) * 0.2);
  },

  fx: {
    tobinShell(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      c.vfx.shape({ kind: Kind.Glow, follow: e.u, x: 0, z: 0.02, y: 0.7, w: E.lerp(20, 60, E.out), col: S1, col2: S3, alpha: E.fadeOut(0.3), life: 0.5, inten: 0.6 });
      c.vfx.shape({ kind: Kind.Ring, follow: e.u, x: 0, z: 0.02, y: (k) => 0.1 + k * 1.2, w: 34, h: 12, p1: 1, col: S0, col2: S2, alpha: E.fadeOut(0.5), life: 0.5, inten: 1.0 });
      bubbles(c, p.x, p.z, 8, 0.4);
      spray(c, p.x, p.z, 0.9, 6, [0.5, 1.4]);
      c.sound('shield', 0.3, 1.2);
    },

    springShell(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 1) * 60;
      c.dir.shake(1.6, 0.12);
      c.dir.shock(x, z, 0.4, 120, 0.35);
      ring(c, x, z, S0, S2, R * 1.3, 0.35, { thick: 0.22, inten: 1.2 });
      ring(c, x, z, FOAM, S3, R * 1.0, 0.5, { thick: 0.4, inten: 0.9, delay: 0.05, layer: 'fx' });
      // a crown of water thrown up and falling back
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        c.vfx.burst({ x: x + Math.cos(a) * 0.5, z: z + Math.sin(a) * 0.4, y: 0.1, n: 2, speed: [1.2, 2], dir: a, spread: 0.2, up: [2.5, 4], life: [0.4, 0.6], size: [1, 2], colors: [S0, S1, S2], kind: 'square', gravity: 10, inten: 1.2 });
      }
      c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0, w: R * 0.9, p1: 3, col: S3, col2: S2, alpha: E.fadeOut(0.4), life: 1.2, depthBias: 4 });
      puff(c, x, z, 8, FOAM, [3, 6], { speed: [1.5, 2.6], radius: 0.4 });
      c.vfx.light({ x, z: z + 0.4, y: 0.4, col: S1, r: 2.4, i: E.lerp(0.7, 0), life: 0.4 });
      c.sound('ice', 0.5, 0.9);
      c.sound('hit', 0.35, 0.6);
    },

    springBubble(c, e) {
      const t = chest(c, e.target), s = chest(c, e.u);
      if (!t) return;
      if (s) c.vfx.burst({ x: s.x, z: s.z, y: s.y, n: 4, speed: [0.5, 1], up: [0.5, 1], life: [0.25, 0.4], size: [1, 2], colors: [S0, S1], kind: 'glow', inten: 1.1 });
      c.vfx.shape({ kind: Kind.Orb, follow: e.target, x: 0, z: 0.03, y: t.y - (c.pos(e.target)?.y ?? 0), w: E.lerp(10, 44, E.outBack), col: S1, col2: S3, alpha: E.fadeInOut(0.1, 0.5), life: 0.7, inten: 0.35, depthBias: 120 });
      c.vfx.shape({ kind: Kind.Ring, follow: e.target, x: 0, z: 0.04, y: t.y - (c.pos(e.target)?.y ?? 0), w: E.lerp(10, 46, E.outBack), p1: 0.8, col: S0, col2: S2, alpha: E.fadeOut(0.5), life: 0.7, inten: 0.9, depthBias: 121 });
    },

    tidepool(c, e) {
      const x = e.x, z = e.z, dur = e.data.dur ?? 4;
      const R = hexR(e.data.r ?? 2) * 60;
      ring(c, x, z, S0, S2, R * 1.2, 0.5, { thick: 0.15, inten: 1.2 });
      c.dir.shake(1.2, 0.15);
      let t = 0;
      c.vfx.run({
        life: dur,
        update: (dt) => {
          t += dt;
          if (h1(t * 77) > 0.4) bubbles(c, x, z, 1, R / 60 * 0.7);
          if (h1(t * 31) > 0.85) {
            const a = h1(t * 3) * 6.28, r = h1(t * 5) * R / 60 * 0.6;
            ring(c, x + Math.cos(a) * r, z + Math.sin(a) * r * 0.7, S0, S2, 24, 0.6, { thick: 0.25, inten: 0.6, layer: 'add' });
          }
        },
        draw: (out) => {
          const k = t / dur;
          const a = Math.min(1, t / 0.3) * (k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1);
          put(out, 'fx', Kind.Disc, x, z, 0.015, R * 1.1, R * 1.1 * 0.383, S2, S3, { a: a * 0.18, p1: 2, bias: -40 });
          put(out, 'add', Kind.Vortex, x, z, 0.02, R * 1.05, R * 1.05 * 0.383, S1, S3, { rot: t * 1.2, p1: 7, p2: 1.4, p3: 0.7, a: a * 0.35, inten: 0.5, bias: -35 });
          // ripples rolling out from the staff
          for (let i = 0; i < 3; i++) {
            const q = (t * 0.6 + i / 3) % 1;
            const w = R * (0.15 + 0.9 * q);
            put(out, 'add', Kind.Ring, x, z, 0.025, w, w * 0.383, S0, S1, { p1: 1, a: a * (1 - q) * 0.7, inten: 0.8, bias: -32 });
          }
          put(out, 'add', Kind.Ring, x, z, 0.03, R * 1.1, R * 1.1 * 0.383, S0, S2, { p1: 1, a: a * (0.6 + 0.2 * Math.sin(t * 5)), inten: 0.9, bias: -30 });
          // caustic sparkles drifting over the surface
          for (let i = 0; i < 8; i++) {
            const ph = t * 0.7 + i * 1.7;
            const px = x + Math.sin(ph * 1.3 + i) * R / 60 * 0.7, pz = z + Math.cos(ph + i * 2) * R / 60 * 0.45;
            put(out, 'add', Kind.Sparkle, px, pz, 0.05, 6, 6, S0, S1, { a: a * (0.5 + 0.5 * Math.sin(t * 6 + i)), inten: 1.3, bias: -20 });
          }
          out.lights.push({ x: out.cam.sx(x), y: out.cam.sy(z, 0.3), z: 20, r: R * 1.2, col: S1, i: 0.3 * a });
        },
      });
      repeatFx(c, dur, 0.5, (i) => { if (i % 2 === 0) c.sound('heal', 0.18, 1.4); });
      c.sound('spell', 0.45, 0.8);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t || e.dtype !== 'magic') return false;
    spray(c, t.x, t.z, t.y, 4);
    return false;
  },

  idle(c, uid, dt) {
    const acc = (drip.get(uid) ?? 0) + dt;
    if (acc < 0.5) { drip.set(uid, acc); return; }
    drip.set(uid, 0);
    const q = c.point(uid, 'tip');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.2], up: [0.2, 0.5], life: [0.4, 0.7], size: [1, 1], colors: [PEARL, mixc(PEARL, S1, 0.5)], kind: 'glow', inten: 1.2, drag: 1 });
  },
};

const drip = new Map<number, number>();

export default fx;
