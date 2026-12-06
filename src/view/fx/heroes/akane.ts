/**
 * Akane, Inkblade — Ink.
 *  passive  Brushed Runes: each cut paints a glowing ink rune over the target (1, 2...); the third bursts
 *           into a splash of ink and vermilion light
 *  attack   Brush Cut: three-beat combo of black-and-red crescents that leave drips of ink
 *  ability  Crescent Script: she flashes through the target; a long calligraphic stroke stays painted on
 *           the ground and the air, then splits
 *  special  Final Calligraphy: the world drains to paper-white; she blinks between up to four foes, a
 *           brush stroke for each, then stamps her red seal and every stroke bleeds ink
 */
import type { HeroFx } from '../api';
import { Kind, E, hexc, DT, chest, pt, ring, puff, hexR, h1, beam, crescent, sAng, after, type C3, type FxCtx, type P3 } from './_kitB';

const INK: C3 = hexc('#16121e');
const INK2: C3 = hexc('#3a2a4a');
const RED: C3 = hexc('#ff3a3a');
const RED2: C3 = hexc('#8a0a1a');
const PAPER: C3 = hexc('#fff4e4');
const GOLD: C3 = hexc('#ffd27a');

function drips(c: FxCtx, x: number, z: number, y: number, n: number) {
  c.vfx.burst({ x, z, y, n, speed: [0.6, 2], up: [0.2, 1.5], life: [0.3, 0.6], size: [1, 2], colors: [INK, INK2], kind: 'square', gravity: 9, additive: false });
}

/** a painted stroke: a dark brush band under a red glowing core */
function stroke(c: FxCtx, a: P3, b: P3, life: number, delay = 0, w = 1) {
  beam(c, a, b, { col: INK, col2: INK2, h: E.lerp(16 * w, 2, E.in), life, delay, inten: 1.0, layer: 'fx', noise: 0.8, pad: 10 });
  beam(c, a, b, { col: PAPER, col2: RED, h: E.lerp(6 * w, 1, E.in), life: life * 0.7, delay, inten: 1.8 });
}

const fx: HeroFx = {
  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.12, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    const h = pt(c, e.u, 'tip');
    if (e.slot === 'cast') {
      if (h) c.vfx.shape({ kind: Kind.Glow, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(4, 16, E.in), col: RED, col2: RED2, life: wind, inten: 0.7 });
      c.sound('charge', 0.25, 1.8);
      return;
    }
    // special: ink washes over the ground under her, the world turns to paper
    c.dir.desat(0.6, wind * 0.6, wind + 0.9, 0.35);
    c.dir.tint([1.08, 1.02, 0.95], wind * 0.6, wind + 0.9, 0.35);
    c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, follow: e.u, x: 0, z: 0, y: 0, w: E.lerp(10, 60, E.out), p1: 3, col: INK, col2: INK2, alpha: (k) => 0.45 * E.fadeOut(0.6)(k), life: wind + 1.2, depthBias: 4 });
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, x: 0, z: 0.02, y: 0.04, flat: true, w: E.lerp(20, 70, E.out), rot: (k) => k * 2, p1: 0, p2: 3, col: RED, col2: RED2, alpha: E.fadeInOut(0.2, 0.8), life: wind, inten: 1.0 });
    c.sound('dark', 0.4, 1.4);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = c.pos(e.u);
    if (!t || !s) return;
    const at = { x: t.x - (t.x - s.x) * 0.2, z: t.z + 0.02, y: t.y };
    const ang = sAng({ x: s.x, z: s.z, y: t.y }, t);
    const v = e.variant;
    const off = v === 0 ? 0.5 : v === 1 ? -0.6 : 1.4;
    crescent(c, at, ang + off, { r: v === 2 ? 26 : 20, span: v === 2 ? 2.2 : 1.6, thick: 0.35, col: INK, col2: INK2, life: 0.2, mirror: v === 1, layer: 'fx', inten: 1 });
    crescent(c, at, ang + off, { r: v === 2 ? 24 : 18, span: v === 2 ? 2 : 1.4, thick: 0.12, col: PAPER, col2: RED, life: 0.14, mirror: v === 1, inten: 1.6 });
    drips(c, t.x, t.z, t.y, 3);
    c.sound('slash', 0.3, 1.3 + v * 0.12);
  },

  fx: {
    inkRune(c, e) {
      const t = chest(c, e.target), p = c.pos(e.target);
      if (!t || !p) return;
      const n = e.data.n ?? 1;
      c.vfx.shape({ kind: Kind.Runes, follow: e.target, x: 0, z: 0.05, y: t.y - p.y + 0.15, w: E.lerp(30, 16 + n * 4, E.out), rot: n, p1: n, p2: 1, col: RED, col2: RED2, alpha: E.fadeOut(0.6), life: 1.6, inten: 1.1, depthBias: 180 });
    },

    inkDetonate(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      after(c, 0.12, () => {
        c.vfx.shape({ kind: Kind.Glow, x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(16, 50, E.out), col: PAPER, col2: RED, alpha: E.fadeOut(0.2), life: 0.25, inten: 0.8 });
        c.vfx.shape({ kind: Kind.Runes, x: t.x, z: t.z + 0.05, y: t.y, w: E.lerp(20, 60, E.out), p1: 3, p2: 1, col: RED, col2: RED2, alpha: E.fadeOut(0.2), life: 0.3, inten: 1.4, depthBias: 180 });
        c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 12, speed: [1.5, 3.5], up: [0.5, 2.5], life: [0.3, 0.6], size: [1, 3], colors: [INK, INK2], kind: 'square', gravity: 8, additive: false });
        c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 8, speed: [1, 3], up: [0, 2], life: [0.2, 0.4], size: [1, 1], colors: [PAPER, RED, GOLD], kind: 'spark', inten: 1.6 });
        c.dir.shake(1.2, 0.08);
        c.sound('dark', 0.35, 1.8);
      });
    },

    crescentScript(c, e) {
      const a: P3 = { x: e.x, z: e.z, y: 0.8 }, b: P3 = { x: e.data.tx, z: e.data.tz, y: 0.8 };
      stroke(c, a, b, 0.7, 0.05, 1.3);
      // the ground keeps the brush mark a little longer
      beam(c, { ...a, y: 0.03 }, { ...b, y: 0.03 }, { col: INK, col2: INK2, h: 10, life: 1.4, alpha: E.fadeOut(0.5), inten: 1, layer: 'fx', noise: 0.9 });
      const n = 6;
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        drips(c, a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, 0.8, 2);
      }
      c.dir.speedLines(0.6, 0.2, b.x, b.z);
      c.dir.shake(1.6, 0.12);
      after(c, 0.22, () => {
        // the stroke splits: a thin red line opens along it
        beam(c, a, b, { col: PAPER, col2: RED, h: E.lerp(1, 8, E.out), alpha: E.fadeOut(0.4), life: 0.3, inten: 2 });
        c.sound('slash', 0.5, 0.9);
      });
      c.sound('blink', 0.4, 1.2);
    },

    finalCalligraphy(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      c.dir.zoom(1.08, p.x, p.z, 0.15, (e.data.n ?? 4) * (e.data.gap ?? 8) / 30, 0.3);
      c.sound('blink', 0.5, 0.8);
    },

    calligraphyCut(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      const from: P3 = { x: e.x, z: e.z, y: 0.9 };
      const i = e.data.i ?? 0;
      // a diagonal brush stroke across the victim
      const d = 0.7;
      const a: P3 = { x: t.x - d, z: t.z + 0.05, y: t.y + (i % 2 ? -0.5 : 0.5) };
      const b: P3 = { x: t.x + d, z: t.z + 0.05, y: t.y + (i % 2 ? 0.5 : -0.5) };
      stroke(c, a, b, 0.9, 0, 1.4);
      beam(c, from, t, { col: INK2, col2: INK, h: 4, life: 0.12, inten: 0.8, layer: 'fx' });
      puff(c, from.x, from.z, 3, [0.15, 0.13, 0.18], [3, 5], { y: 0.6, speed: [0.3, 0.8] });
      drips(c, t.x, t.z, t.y, 6);
      c.dir.hitstop(0.035);
      c.dir.shake(1.5, 0.08);
      c.sound('slash', 0.55, 1.1 + i * 0.12);
    },

    calligraphySeal(c, e) {
      const x = e.x, z = e.z;
      c.dir.hitstop(0.06);
      c.dir.flash(RED, 0.15, 0.15);
      c.dir.shake(3, 0.2);
      c.vfx.shape({ kind: Kind.Square, x, z: z + 0.05, y: 1.6, w: E.lerp(60, 26, E.outBack), rot: 0.1, col: RED, col2: RED2, alpha: E.fadeOut(0.5), life: 1.0, inten: 1.2, depthBias: 230 });
      c.vfx.shape({ kind: Kind.Runes, x, z: z + 0.06, y: 1.6, w: E.lerp(50, 22, E.outBack), p1: 5, p2: 1, col: PAPER, col2: GOLD, alpha: E.fadeOut(0.5), life: 1.0, inten: 1.4, depthBias: 231 });
      ring(c, x, z, RED, RED2, hexR(1.5) * 60, 0.4, { thick: 0.2 });
      c.vfx.burst({ x, z, y: 1.4, n: 16, speed: [1, 3], up: [0, 2], life: [0.4, 0.8], size: [1, 2], colors: [RED, GOLD, PAPER], kind: 'spark', gravity: 2, inten: 1.6 });
      c.sound('boom', 0.4, 1.4);
      c.sound('holy', 0.3, 0.7);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t || e.dtype !== 'phys') return false;
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 22 : 12, 2, E.out), col: PAPER, col2: RED, life: 0.12, inten: 1.5, depthBias: 220 });
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.45 : 0.2, 1.4 + h1(e.t) * 0.2);
    return true;
  },
  // ink beads gather on the blade and drip off its tip
  idle(c, uid, dt) {
    const acc = (idleT.get(uid) ?? 0) + dt;
    if (acc < 0.7) { idleT.set(uid, acc); return; }
    idleT.set(uid, h1(acc * 97 + uid) * 0.25);
    const q = c.point(uid, 'tip');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.05], up: [-0.2, 0], life: [0.45, 0.6], size: [1, 2], colors: [INK, INK2, RED2], kind: 'square', gravity: 5, additive: false });
  },
};

const idleT = new Map<number, number>();

export default fx;
