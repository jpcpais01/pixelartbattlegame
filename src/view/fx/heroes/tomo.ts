/**
 * Tomo, the Shrine Shell. Jade, temple gold and paper-lantern warmth: his
 * staff rings on every strike, Shell Up seals him in a glowing jade shell,
 * Temple Bell rolls out a golden bell-wave with a giant ghost bell, and
 * Sanctuary Shell raises a hexagon-scaled jade dome that blooms with petals
 * as it fades.
 */
import type { HeroFx } from '../api';
import { DT } from '../../../sim/battle';
import { Kind, E, hexc, WHITE, PPU, GROUND, type C3, type FxCtx, chest, pt, shape, quad, later, alive, clamp01 } from './_kitA';
import { ring, h1, repeatFx } from './_kitB';

const JADE: C3 = hexc('#8ae0b0');
const JADE2: C3 = hexc('#2a8a6a');
const GOLD: C3 = hexc('#ffd88a');
const GOLD2: C3 = hexc('#e0a04a');
const LAMP: C3 = hexc('#ffc86a');
const PETAL: C3 = hexc('#ffd0e0');

function chime(c: FxCtx, x: number, z: number, y: number) {
  c.vfx.burst({ x, z, y, n: 4, speed: [0.3, 0.9], up: [0.3, 0.9], life: [0.3, 0.6], size: [1, 2], colors: [WHITE, GOLD, GOLD2], kind: 'star', inten: 1.5 });
}

/** a ghostly temple bell (drawn from shapes) swinging over a point */
function ghostBell(c: FxCtx, x: number, z: number, life: number) {
  let t = 0;
  c.vfx.run({
    life,
    update: (dt) => { t += dt; },
    draw: (out) => {
      const k = t / life;
      const a = (k < 0.15 ? k / 0.15 : k > 0.6 ? 1 - (k - 0.6) / 0.4 : 1) * 0.85;
      const sw = Math.sin(t * 14) * 0.25 * (1 - k);
      const y = 2.2 + E.out(Math.min(1, k * 4)) * 0.2;
      quad(out, 'add', Kind.Glow, x, z, y, 70, 70, GOLD, GOLD2, { a: a * 0.5, p1: 1.4, inten: 0.6 });
      // bell body: a dome on a wide lip
      quad(out, 'add', Kind.Orb, x + sw * 0.2, z, y + 0.15, 30, 34, GOLD, GOLD2, { a, inten: 1.1, rot: sw });
      quad(out, 'add', Kind.Square, x + sw * 0.3, z, y - 0.22, 40, 5, WHITE, GOLD, { a, inten: 1.3, rot: sw });
      quad(out, 'add', Kind.Square, x + sw * 0.1, z, y + 0.52, 6, 6, GOLD, GOLD2, { a, inten: 1.2 });
    },
  });
}

/** the jade dome: an ellipse silhouette with a hexagon-scale ground pattern */
function dome(c: FxCtx, uid: number, x: number, z: number, R: number, dur: number) {
  let t = 0, fade = 1, pulse = 0;
  const W = R * 2 * PPU;
  c.vfx.run({
    life: dur + 0.6,
    update: (dt) => {
      t += dt;
      if (!alive(c, uid) && t > 0.3) fade = Math.max(0, fade - dt * 3);
      else if (t > dur) fade = Math.max(0, 1 - (t - dur) / 0.5);
      if (t - pulse >= 0.5 && t < dur) {
        pulse = t;
        shape(c, { kind: Kind.Ring, layer: 'add', flat: true, x, z, y: 0.03, w: E.lerp(W * 0.2, W * 0.98, E.out), p1: 1, p2: E.lerp(0.1, 1, E.in), col: GOLD, col2: JADE2, life: 0.5, inten: 0.9 });
      }
      if (fade > 0 && c.vfx.rand() < 0.35) {
        const a = c.vfx.rand() * Math.PI * 2, r = Math.sqrt(c.vfx.rand()) * R * 0.9;
        c.vfx.burst({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.9, y: 0.1, n: 1, speed: [0, 0.1], up: [0.4, 0.9], life: [0.6, 1.0], size: [1, 1], colors: [WHITE, JADE, JADE2], kind: 'square', inten: 1.3 });
      }
    },
    draw: (out) => {
      if (fade <= 0) return;
      const w = W * E.outBack(clamp01(t / 0.35));
      const sh = 0.5 + 0.5 * Math.sin(t * 5);
      quad(out, 'add', Kind.Ring, x, z, 0, w, w * 0.82, JADE, JADE2, { a: fade, p1: 2.2, p2: 0.3 + sh * 0.15, inten: 0.9, bias: -20 });
      quad(out, 'add', Kind.Glow, x, z, 0.25, w, w * 0.8, JADE, JADE2, { a: 0.16 * fade, p1: 0.8, inten: 0.25, bias: -30 });
      quad(out, 'add', Kind.Runes, x, z, 0.02, w * 0.95, w * 0.95 * GROUND, GOLD, JADE2, { a: 0.5 * fade, p1: 0.3, p2: 6, inten: 0.7, floor: true });
    },
  });
  c.vfx.light({ x, z, y: 1.2, col: JADE, r: E.lerp(R * 1.4, R * 1.1), i: E.lerp(0.35, 0.15, E.out), life: dur, flicker: 0.1 });
}

const fx: HeroFx = {
  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    const p = c.pos(e.u);
    if (!p || e.slot === 'attack') return;
    const l = pt(c, e.u, 'lantern') ?? pt(c, e.u, 'tip');
    if (e.slot === 'cast') {
      // the staff rises and its rings shiver with light
      if (l) shape(c, { kind: Kind.Glow, layer: 'add', x: l.x, z: l.z + 0.03, y: l.y, w: E.lerp(6, 34, E.in), col: GOLD, col2: GOLD2, life: wind, inten: 1 });
      repeatFx(c, wind, 0.12, () => { const q = pt(c, e.u, 'tip'); if (q) chime(c, q.x, q.z, q.y); });
      c.sound('chime', 0.3, 0.9);
      return;
    }
    // Sanctuary Shell: he pulls into his shell, the shell glows jade
    shape(c, { kind: Kind.Glow, layer: 'add', follow: e.u, x: 0, z: 0.04, y: 0.6, w: E.lerp(20, 56, E.in), col: JADE, col2: JADE2, p1: 1.8, life: wind, inten: 0.6 });
    c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.1, n: 10, speed: [0.1, 0.3], up: [0.8, 1.4], life: [0.4, 0.6], size: [1, 2], colors: [WHITE, JADE], kind: 'glow', radius: 0.5, inten: 1.4 });
    c.sound('holy', 0.35, 1.1);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target);
    if (!t) return;
    shape(c, { kind: Kind.Shock, layer: 'add', x: t.x, z: t.z + 0.04, y: t.y + 0.1, w: E.lerp(8, 30, E.out), p1: 0.3, p2: E.lerp(0, 1, E.in), col: GOLD, col2: JADE2, life: 0.18, inten: 1.3 });
    chime(c, t.x, t.z, t.y + 0.1);
    c.sound('chime', 0.2, 1.3 + h1(e.t) * 0.3);
    c.sound('hit', 0.2, 0.9);
  },

  fx: {
    shellUp(c, e) {
      const dur = e.data.dur ?? 2;
      shape(c, { kind: Kind.Orb, layer: 'add', follow: e.u, x: 0, z: 0.05, y: 0.55, w: E.lerp(30, 56, E.outBack), h: E.lerp(24, 46, E.outBack), col: JADE, col2: JADE2, alpha: E.fadeInOut(0.08, 0.85), life: dur, inten: 0.5 });
      shape(c, { kind: Kind.Ring, layer: 'add', follow: e.u, x: 0, z: 0.05, y: 0.55, w: 58, h: 48, p1: 1.6, p2: 0.5, col: WHITE, col2: JADE, alpha: E.fadeInOut(0.08, 0.85), life: dur, inten: 0.9 });
      repeatFx(c, dur, 0.15, () => { const q = c.pos(e.u); if (q) c.vfx.burst({ x: q.x, z: q.z, y: 0.2, n: 1, speed: [0, 0.2], up: [0.5, 1], life: [0.4, 0.7], size: [1, 2], colors: [WHITE, JADE], kind: 'glow', radius: 0.35, inten: 1.3 }); });
      c.dir.hitstop(0.04);
      c.sound('shield', 0.45, 0.8);
    },

    templeBell(c, e) {
      const x = e.x, z = e.z, R = (e.data.r ?? 2) * PPU * 1.2;
      ghostBell(c, x, z, 1.0);
      c.dir.shake(1.5, 0.15);
      // three rolling bell-waves, one per peal
      for (let i = 0; i < 3; i++) {
        ring(c, x, z, i ? GOLD : WHITE, GOLD2, R * (2.2 - i * 0.3), 0.6, { delay: i * 0.14, thick: 0.12, inten: 1.5 - i * 0.3 });
        later(c, i * 0.14, () => c.sound('chime', 0.45 - i * 0.1, 0.6 + i * 0.12));
      }
      c.dir.shock(x, z, 0.4, 5, 0.5);
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(R * 0.5, R * 1.6, E.out), p1: 0.4, p2: 6, col: GOLD, col2: JADE2, alpha: E.fadeOut(0.3), life: 0.8, inten: 1 });
      c.vfx.light({ x, z, y: 1.5, col: GOLD, r: 3.5, i: E.lerp(0.6, 0), life: 0.6 });
      c.sound('holy', 0.4, 0.9);
    },

    bellBlessing(c, e) {
      const q = chest(c, e.target);
      if (!q) return;
      shape(c, { kind: Kind.Glow, layer: 'add', follow: e.target, x: 0, z: 0.04, y: 0.7, w: E.lerp(14, 40, E.out), col: GOLD, col2: JADE2, alpha: E.fadeOut(0.3), life: 0.5, inten: 0.7, delay: 0.1 });
      chime(c, q.x, q.z, q.y + 0.3);
    },

    sanctuaryShell(c, e) {
      dome(c, e.u, e.x, e.z, (e.data.r ?? 2) * 1.1 + 0.4, e.data.dur ?? 4);
      ring(c, e.x, e.z, WHITE, JADE2, 200, 0.4, { thick: 0.18, inten: 1.6 });
      c.dir.shake(1.5, 0.12);
      c.sound('shield', 0.5, 0.7);
      c.sound('holy', 0.4, 1.0);
    },

    sanctuaryBloom(c, e) {
      const x = e.x, z = e.z;
      c.vfx.burst({ x, z, y: 1.4, n: 40, speed: [0.5, 2.2], up: [0.2, 1.2], life: [0.8, 1.4], size: [2, 3], colors: [PETAL, WHITE, GOLD], kind: 'petal', gravity: 0.8, drag: 1.5, radius: 0.8, additive: false });
      ring(c, x, z, LAMP, JADE2, 200, 0.5, { thick: 0.15 });
      c.vfx.light({ x, z, y: 1, col: LAMP, r: 3.5, i: E.lerp(0.5, 0), life: 0.6 });
      c.sound('heal', 0.4, 1.0);
      c.sound('chime', 0.3, 1.2);
    },
  },

  idle(c, uid, dt) {
    const acc = (glow.get(uid) ?? 0) + dt;
    if (acc < 0.5) { glow.set(uid, acc); return; }
    glow.set(uid, 0);
    const q = c.point(uid, 'lantern');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.08], up: [0.2, 0.5], life: [0.4, 0.7], size: [1, 1], colors: [LAMP, GOLD2], kind: 'glow', inten: 1.3, drag: 1 });
  },
};

const glow = new Map<number, number>();

export default fx;
