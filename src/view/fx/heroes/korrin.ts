/**
 * Korrin, Runehammer — Earth. Hammer blows that crack the stone and kick up
 * baked rock debris, glowing rune glyphs that orbit him as his plating stacks,
 * Rune Quake erupting crystal shards in the surrounding hexes, and Mountain's
 * Wrath: a leap that brands the landing zone and a field of amber crystal
 * pillars bursting from the earth.
 */
import type { HeroFx } from '../api';
import { DT } from '../../../sim/battle';
import { hexX, hexZ, HEX_W } from '../../../sim/hex';
import {
  ASSETS, Kind, E, hexc, mixc, WHITE, GROUND, PPU, type C3, type FxCtx,
  chest, pt, sheet, drawSpr, quad, sprFx, debris, groundRing, dust, later, alive, h1, shape,
} from './_kitA';
import { vexArc } from './vex';

const RUNE: C3 = hexc('#ffaa44');
const RUNE2: C3 = hexc('#c25a1c');
const HOTR: C3 = hexc('#ffe2a0');
const EARTH: C3 = [0.62, 0.5, 0.38];
const ROCKS = ['rockA', 'rockB', 'rockC', 'rockD'];
const AMB = ['ambA', 'ambB'];

const blows = new Map<number, number>();
const zone = new Map<number, { x: number; z: number }>();

/** a crystal field erupting at the given spots (reveal from the ground, hold, crumble) */
function crystals(c: FxCtx, spots: { x: number; z: number; t0: number; name: string; hold: number }[]) {
  const S = sheet(c);
  let t = 0;
  const done = new Set<number>();
  c.vfx.run({
    life: Math.max(...spots.map((s) => s.t0 + s.hold)) + 0.2,
    update: (dt) => {
      t += dt;
      spots.forEach((s, i) => {
        if (t >= s.t0 && t - dt < s.t0) {
          c.vfx.burst({ x: s.x, z: s.z, y: 0.1, n: 3, speed: [0.5, 1.5], up: [1, 2.5], life: [0.25, 0.45], size: [1, 2], colors: [HOTR, RUNE, RUNE2], kind: 'square', gravity: 8, inten: 1.17 });
          c.vfx.burst({ x: s.x, z: s.z, y: 0.1, n: 1, speed: [0.3, 0.8], up: [0.2, 0.5], life: [0.4, 0.7], size: [3, 5], colors: [EARTH, mixc(EARTH, [0.3, 0.28, 0.3], 0.5)], kind: 'smoke', drag: 4, additive: false, inten: 0.8 });
        }
        if (t >= s.t0 + s.hold && !done.has(i)) {
          done.add(i);
          debris(c, s.x, s.z, 0.3, i % 2 ? AMB : [...AMB, 'rockB'], 3, { speed: [0.5, 1.6], up: [1.5, 3], life: [0.4, 0.7] });
        }
      });
    },
    draw: (out) => {
      if (!S) return;
      spots.forEach((s, i) => {
        const lt = t - s.t0;
        if (lt < 0 || lt > s.hold + 0.12) return;
        const rise = lt < 0.08 ? E.outBack(lt / 0.08) : 1;
        const sink = lt > s.hold ? 1 - (lt - s.hold) / 0.12 : 1;
        drawSpr(out, S.tex, S.r[s.name], s.x, s.z, 0, { reveal: Math.min(1, rise) * sink, flip: i % 2 === 0, flash: 0.7 - lt * 7, inten: 1.05 });
        if (lt < 0.15) quad(out, 'add', Kind.Glow, s.x, s.z + 0.02, 0.35, 14, 22, RUNE, RUNE2, { p1: 1.8, inten: 0.35 * (1 - lt / 0.15) });
      });
    },
  });
}

/** rune glyphs that leap out of the ground and fade upward */
function runeSparks(c: FxCtx, x: number, z: number, n: number, spread: number, delay = 0) {
  for (let i = 0; i < n; i++) {
    const a = h1(i * 7 + x * 13) * Math.PI * 2, r = spread * Math.sqrt(h1(i * 3 + z * 5));
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.8;
    sprFx(c, 'rune' + (i % 6), 0.55, (k) => ({ x: px, z: pz, y: 0.2 + E.out(k) * 1.1, anchor: 'center', layer: 'add', col: mixc(RUNE, HOTR, 0.4), alpha: 1 - E.in(k), inten: 1.3 }), delay + i * 0.02);
  }
}

const korrin: HeroFx = {
  assets: ASSETS,

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      // runes on the hammer head kindle before the blow
      let t = -Math.max(0, wind - 0.18);
      c.vfx.run({
        life: wind,
        update: (dt) => { t += dt; },
        draw: (out) => {
          if (t < 0) return;
          const h = pt(c, e.u, 'handR');
          if (!h) return;
          const k = Math.min(1, t / 0.18);
          quad(out, 'add', Kind.Glow, h.x, h.z + 0.02, h.y + 0.15, 8 + k * 8, 8 + k * 8, RUNE, RUNE2, { p1: 1.5, inten: 0.6 + k * 0.6 });
        },
      });
      return;
    }
    const p = c.pos(e.u);
    if (!p) return;
    if (e.slot === 'cast') {
      // rune circle wakes under him; glyphs lift from the six surrounding hexes
      const R = 1.55;
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.03, w: E.lerp(20, R * 2 * PPU, E.outBack), p1: 1.2, p2: 4, col: RUNE, col2: RUNE2, alpha: E.fadeInOut(0.1, 0.9), life: wind + 0.15, inten: E.lerp(0.5, 1.1) });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.52;
        const rx = p.x + Math.cos(a) * HEX_W, rz = p.z + Math.sin(a) * HEX_W * 0.87;
        sprFx(c, 'rune' + i, wind, (k) => ({ x: rx, z: rz, y: 0.1 + E.out(k) * 0.5, anchor: 'center', layer: 'add', col: mixc(RUNE, HOTR, k * 0.5), alpha: Math.min(1, k * 3), inten: 0.9 + k * 0.6 }));
      }
      c.vfx.light({ x: p.x, z: p.z, y: 0.6, col: RUNE, r: 2, i: E.lerp(0.1, 0.45), life: wind });
      c.sound('charge', 0.4, 0.8);
      return;
    }
    // Mountain's Wrath: brand the landing zone while he is airborne
    const u = c.battle.byId.get(e.u);
    const lc = u?.mem.lc, lr = u?.mem.lr;
    const zx = lc !== undefined && lr !== undefined ? hexX(lc, lr) : p.x, zz = lc !== undefined && lr !== undefined ? hexZ(lc, lr) : p.z;
    zone.set(e.u, { x: zx, z: zz });
    const R = 2.4 * HEX_W;
    shape(c, { kind: Kind.Runes, layer: 'add', flat: true, x: zx, z: zz, y: 0.03, w: E.lerp(40, R * 2 * PPU, E.out), p1: -0.8, p2: 5, col: RUNE, col2: RUNE2, alpha: E.fadeInOut(0.15, 0.92), life: wind + 0.1, inten: E.lerp(0.4, 1.1, E.in) });
    shape(c, { kind: Kind.Shock, layer: 'add', flat: true, x: zx, z: zz, y: 0.02, w: E.lerp(R * 2 * PPU, 16, E.in), p1: 0.1, p2: E.lerp(0.5, 0.1), col: RUNE, col2: RUNE2, life: wind, inten: 0.75 });
    // ember and rune trail behind him through the air
    let t = 0;
    c.vfx.run({
      life: wind,
      update: (dt) => {
        t += dt;
        const q = chest(c, e.u);
        if (q && c.vfx.rand() < 0.8) c.vfx.burst({ x: q.x, z: q.z, y: q.y, n: 1, speed: [0, 0.2], up: [-0.2, 0.2], life: [0.25, 0.45], size: [1, 2], colors: [HOTR, RUNE, RUNE2], kind: 'ember', radius: 0.2, inten: 1.17 });
      },
      draw: (out) => {
        const h = pt(c, e.u, 'handR');
        if (h) quad(out, 'add', Kind.Glow, h.x, h.z + 0.02, h.y + 0.15, 22, 22, RUNE, RUNE2, { p1: 1.6, inten: 0.6 + (t / wind) * 0.6 });
      },
    });
    c.vfx.light({ x: zx, z: zz, y: 0.5, col: RUNE, r: R, i: E.lerp(0.05, 0.4, E.in), life: wind });
    c.sound('charge', 0.6, 0.7);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const s = c.pos(e.u), t = c.pos(e.target);
    if (!s || !t) return;
    const n = (blows.get(e.u) ?? 0) + 1;
    blows.set(e.u, n);
    const heavy = n % 3 === 0;
    const x = t.x + (s.x - t.x) * 0.25, z = t.z + (s.z - t.z) * 0.25 + 0.02;
    shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: heavy ? 40 : 26, p1: heavy ? 7 : 5, p2: 1, col: HOTR, col2: RUNE2, inten: E.lerp(heavy ? 1.4 : 1, 0), alpha: E.fadeOut(0.5), life: 0.7, e3: x * 11 + n });
    groundRing(c, x, z, mixc(EARTH, HOTR, 0.4), RUNE2, heavy ? 44 : 28, 0.25, { thick: 0.3, inten: 1 });
    debris(c, x, z, 0.1, ROCKS, heavy ? 5 : 3, { speed: [0.6, 1.8], up: [1.5, heavy ? 3.5 : 2.6], life: [0.35, 0.6] });
    dust(c, x, z, heavy ? 5 : 3, { col: EARTH, size: [3, 5] });
    c.vfx.burst({ x, z, y: 0.2, n: heavy ? 8 : 4, speed: [1, 2.6], up: [0.8, 2.4], life: [0.2, 0.4], size: [1, 2], colors: [HOTR, RUNE, RUNE2], kind: 'spark', gravity: 6, inten: 1.33 });
    if (heavy) { c.dir.shake(2, 0.1); runeSparks(c, x, z, 2, 0.3); }
    c.sound('hit', 0.45, 0.6 + (n % 3) * 0.05);
  },

  fx: {
    runicPlating(c, e) {
      const n = Math.max(1, Math.min(5, e.data.n ?? 1));
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2;
        sprFx(c, 'rune' + i, 0.45, (k) => {
          const q = chest(c, e.u);
          if (!q) return null;
          const a = a0 + k * 5;
          const r = 0.7 * (1 - E.in(k));
          return { x: q.x + Math.cos(a) * r, z: q.z + Math.sin(a) * r * 0.5 + 0.02, y: q.y + Math.sin(a) * 0.1, anchor: 'center', layer: 'add', col: mixc(RUNE, HOTR, k), inten: 1.2 + k * 0.5, alpha: Math.min(1, k * 4) };
        });
      }
      later(c, 0.45, () => {
        const q = chest(c, e.u);
        if (!q || !alive(c, e.u)) return;
        c.vfx.shape({ kind: Kind.Sparkle, x: q.x, z: q.z + 0.03, y: q.y, w: E.lerp(26, 4, E.out), col: WHITE, col2: RUNE, life: 0.18, inten: 1.8 });
        c.vfx.shape({ kind: Kind.Ring, follow: e.u, x: 0, z: 0.02, y: 0.85, w: E.lerp(16, 40, E.out), h: E.lerp(18, 46, E.out), p1: 1, p2: E.lerp(0, 1, E.in), col: HOTR, col2: RUNE, life: 0.3, inten: 1.1 });
        c.sound('shield', 0.35, 0.75);
      });
    },

    runeQuake(c, e) {
      const R = ((e.data.r ?? 1) + 0.45) * HEX_W;
      const x = e.x, z = e.z;
      shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: R * 2 * PPU, p1: 10, p2: 1, col: HOTR, col2: RUNE2, inten: E.lerp(1.6, 0), alpha: E.fadeOut(0.6), life: 1.3, e3: x * 7 + z });
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, x, z, y: 0.03, w: R * 2 * PPU, p1: 2.5, p2: 4, col: HOTR, col2: RUNE, alpha: E.fadeOut(0.3), life: 0.5, inten: 1.2 });
      groundRing(c, x, z, HOTR, RUNE2, R * 2 * PPU * 1.1, 0.35, { thick: 0.28, from: 0.1 });
      const spots: { x: number; z: number; t0: number; name: string; hold: number }[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.52;
        spots.push({ x: x + Math.cos(a) * HEX_W, z: z + Math.sin(a) * HEX_W * 0.87, t0: 0.03 + i * 0.015, name: i % 2 ? 'pillarB' : 'pillarD', hold: 0.45 });
        spots.push({ x: x + Math.cos(a + 0.5) * HEX_W * 0.62, z: z + Math.sin(a + 0.5) * HEX_W * 0.55, t0: 0.06 + i * 0.015, name: 'pillarD', hold: 0.35 });
      }
      crystals(c, spots);
      runeSparks(c, x, z, 6, R * 0.8, 0.02);
      debris(c, x, z, 0.1, ROCKS, 7, { speed: [1, 2.6], up: [2, 4] });
      dust(c, x, z, 8, { col: EARTH, speed: [1.2, 2.6], radius: 0.6 });
      c.vfx.light({ x, z, y: 0.5, col: RUNE, r: R * 1.5, i: E.lerp(0.45, 0), life: 0.45 });
      c.dir.hitstop(0.05);
      c.dir.shake(3, 0.2);
      c.dir.shock(x, z, 0.6, 130, 0.4);
      c.sound('quake', 0.7);
      c.sound('boom', 0.4, 0.8);
    },

    mountainsWrath(c, e) {
      const R = ((e.data.r ?? 2) + 0.4) * HEX_W;
      const x = e.x, z = e.z;
      zone.delete(e.u);
      c.dir.hitstop(0.09);
      c.dir.shake(6, 0.35);
      c.dir.flash(HOTR, 0.05, 0.16);
      c.dir.shock(x, z, 1.1, 170, 0.55);
      shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: R * 2 * PPU, p1: 13, p2: 1, col: HOTR, col2: RUNE2, inten: E.lerp(1.8, 0), alpha: E.fadeOut(0.7), life: 2, e3: x * 5 + z * 3 });
      groundRing(c, x, z, HOTR, RUNE2, R * 2 * PPU * 1.1, 0.45, { thick: 0.22, from: 0.05 });
      groundRing(c, x, z, mixc(EARTH, HOTR, 0.3), RUNE2, R * 2 * PPU * 0.7, 0.35, { thick: 0.35, delay: 0.06 });
      // the crystal field: an inner ring under the hexes next to the centre, an outer ring at 2 hexes
      const spots: { x: number; z: number; t0: number; name: string; hold: number }[] = [];
      spots.push({ x, z: z - 0.05, t0: 0, name: 'pillarC', hold: 0.9 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.52;
        spots.push({ x: x + Math.cos(a) * HEX_W, z: z + Math.sin(a) * HEX_W * 0.87, t0: 0.05 + h1(i) * 0.03, name: i % 2 ? 'pillarA' : 'pillarC', hold: 0.8 });
        const b = a + 0.52;
        spots.push({ x: x + Math.cos(b) * HEX_W * 1.85, z: z + Math.sin(b) * HEX_W * 1.6, t0: 0.11 + h1(i + 9) * 0.04, name: i % 2 ? 'pillarB' : 'pillarA', hold: 0.7 });
        spots.push({ x: x + Math.cos(a) * HEX_W * 2.15, z: z + Math.sin(a) * HEX_W * 1.85, t0: 0.15 + h1(i + 5) * 0.04, name: 'pillarD', hold: 0.55 });
      }
      crystals(c, spots);
      runeSparks(c, x, z, 8, R * 0.7, 0.05);
      debris(c, x, z, 0.2, ROCKS, 10, { speed: [1.5, 3.5], up: [3, 5.5], life: [0.6, 1] });
      dust(c, x, z, 12, { col: EARTH, speed: [2, 4], radius: R * 0.5, size: [4, 7] });
      c.vfx.burst({ x, z, y: 0.3, n: 14, speed: [2, 4.5], up: [1, 4], life: [0.3, 0.6], size: [1, 2], colors: [WHITE, HOTR, RUNE, RUNE2], kind: 'spark', gravity: 6, inten: 1.25 });
      c.vfx.light({ x, z, y: 0.8, col: RUNE, r: R * 1.1, i: E.lerp(0.32, 0), life: 0.9 });
      c.sound('quake', 1);
      c.sound('boom', 0.7, 0.7);
    },

    stormwheelHit() { /* drawn by Vex */ },
    arc: vexArc, // Vex's chain arc is routed by the previous enemy
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 3) - 0.5) * 0.2 };
    if (e.dtype === 'magic') {
      c.vfx.shape({ kind: Kind.Glow, x: at.x, z: at.z, y: at.y, w: E.lerp(8, 22, E.out), col: RUNE, col2: RUNE2, alpha: E.fadeOut(0.2), life: 0.2, inten: 1 });
      c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 6, speed: [1, 2.6], up: [0, 2], life: [0.2, 0.4], size: [1, 2], colors: [HOTR, RUNE, RUNE2], kind: 'square', gravity: 7, inten: 1.25 });
      return true;
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 26 : 14, 3, E.out), col: WHITE, col2: RUNE, life: 0.11, inten: 1.9 });
    c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: e.crit ? 9 : 4, speed: [1, e.crit ? 3.5 : 2.4], up: [0, 2], life: [0.2, 0.4], size: [1, 2], colors: [HOTR, EARTH, RUNE2], kind: 'square', gravity: 8, inten: 1.1 });
    if (e.crit) {
      c.dir.hitstop(0.05);
      c.dir.shake(3, 0.12);
      c.sound('crit', 0.6, 0.8);
    }
    return true;
  },

  idle(c, uid, _dt, out) {
    // Runic Plating stacks orbit his shins as glowing glyphs
    const u = c.battle.byId.get(uid);
    const n = Math.min(5, u?.mem.runes ?? 0);
    if (!n) return;
    const S = sheet(c);
    const p = c.pos(uid);
    if (!S || !p) return;
    for (let i = 0; i < n; i++) {
      const a = c.time * 1.3 + (i / n) * Math.PI * 2;
      const pulse = 0.75 + 0.25 * Math.sin(c.time * 4 + i * 1.7);
      drawSpr(out, S.tex, S.r['rune' + i], p.x + Math.cos(a) * 0.42, p.z + Math.sin(a) * 0.26, p.y + 0.28 + Math.sin(c.time * 2 + i) * 0.04, { anchor: 'center', layer: 'add', col: RUNE, inten: 0.75 * pulse, bias: Math.sin(a) > 0 ? 6 : -8 });
    }
  },
};

void GROUND;
export default korrin;
