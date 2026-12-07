/**
 * Halvard, the Oathwall. Steel-blue and gold: heavy white-gold cuts, a ghostly
 * kite shield for the parry and the bash, Aegis Slam cracks the ground in a
 * ring of shield light, and Oath of the Wall plants a giant spectral sword
 * whose oath-chains bind every ally's shield to his.
 */
import type { HeroFx } from '../api';
import { DT } from '../../../sim/battle';
import { ASSETS, Kind, E, hexc, mixc, WHITE, PPU, type C3, type FxCtx, chest, pt, sang, shape, sheet, drawSpr, quad, sprFx, debris, groundRing, dust, later, alive, clamp01 } from './_kitA';
import { beam, ring, h1 } from './_kitB';

const GOLD: C3 = hexc('#ffd27a');
const GOLD2: C3 = hexc('#e08a2a');
const STEEL: C3 = hexc('#bcd4ff');
const BLUE: C3 = hexc('#4a7ad8');
const DEEP: C3 = hexc('#1c2a6a');

const swing = new Map<number, number>();

function cut(c: FxCtx, uid: number, target: number) {
  const t = chest(c, target), s = chest(c, uid);
  if (!t || !s) return;
  const n = (swing.get(uid) ?? 0) + 1;
  swing.set(uid, n);
  const flip = n % 2 === 0;
  const ang = sang(s, t);
  const at = { x: t.x - (t.x - s.x) * 0.25, z: t.z - (t.z - s.z) * 0.25 + 0.03, y: t.y + 0.05 };
  const rot = ang + (flip ? Math.PI - 0.3 : 0.3);
  shape(c, { kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 42, rot, flip, p1: E.lerp(0.05, 1, E.out), p2: 2.4, e0: 0.34, col: mixc(GOLD, WHITE, 0.55), col2: GOLD2, life: 0.16, inten: 2 });
  shape(c, { kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 32, rot: rot + (flip ? 0.22 : -0.22), flip, p1: E.lerp(0, 1, E.out), p2: 2, e0: 0.2, col: STEEL, col2: BLUE, life: 0.16, delay: 0.03, inten: 1.5 });
  const dir = Math.atan2(t.z - s.z, t.x - s.x) + (flip ? 1.1 : -1.1);
  c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 5, speed: [1.5, 3.2], up: [0.2, 1.8], dir, spread: 1.1, life: [0.18, 0.36], size: [1, 2], colors: [WHITE, GOLD, GOLD2], kind: 'spark', gravity: 4, drag: 3, inten: 1.5 });
  c.vfx.light({ x: at.x, z: at.z, y: at.y, col: GOLD, r: 1.2, i: E.lerp(0.3, 0), life: 0.16 });
  c.sound('slash', 0.4, 0.92 + (n % 3) * 0.05);
}

/** the ghost kite shield flashing up in front of him */
function ghostShield(c: FxCtx, uid: number, toward: number | null, life: number, big = false) {
  const p = c.pos(uid);
  if (!p) return;
  let f = c.facing(uid);
  const t = toward !== null ? c.pos(toward) : null;
  if (t) { const dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz) || 1; f = { fx: dx / l, fz: dz / l }; }
  sprFx(c, 'ghostShield', life, (k) => {
    const q = c.pos(uid);
    if (!q) return null;
    const pop = E.outBack(clamp01(k * 4));
    return { x: q.x + f.fx * 0.38, z: q.z + f.fz * 0.38 + 0.05, y: q.y + 0.75, anchor: 'center', layer: 'add', scale: big ? 2 : 1, alpha: (k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3) * pop, inten: 1.2 - k * 0.5, flash: k < 0.2 ? 1 - k * 5 : 0, flashCol: WHITE };
  });
}

/** the giant spectral oath-sword that falls and stays planted */
function oathSword(c: FxCtx, uid: number, x: number, z: number, dur: number) {
  const S = sheet(c);
  let t = 0;
  c.vfx.run({
    life: dur + 0.5,
    update: (dt) => { t += dt; },
    draw: (out) => {
      if (!S) return;
      const fall = clamp01(t / 0.16);
      const fade = t > dur ? 1 - (t - dur) / 0.5 : !alive(c, uid) ? 0.5 : 1;
      const y = (1 - E.in(fall)) * 3.2;
      const flick = 0.85 + 0.15 * Math.sin(t * 11);
      quad(out, 'add', Kind.Glow, x, z - 0.02, 0.8 + y, 26, 46, GOLD, BLUE, { a: fade, p1: 1.6, inten: 0.55 * flick });
      drawSpr(out, S.tex, S.r.greatsword, x, z, y, { reveal: fall < 1 ? 1 : 0.78, alpha: fade, inten: 1.1, layer: 'fx', bias: 2, flash: fall < 1 ? 0.6 : 0, flashCol: WHITE });
    },
  });
}

const fx: HeroFx = {
  assets: ASSETS,

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    const p = c.pos(e.u);
    if (!p) return;
    if (e.slot === 'attack') {
      if (e.variant === 1) ghostShield(c, e.u, e.target, wind + 0.12);
      return;
    }
    if (e.slot === 'cast') {
      // the shield rises: a ring of steel light gathers under him
      shape(c, { kind: Kind.Shock, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.02, w: E.lerp(60, 18, E.in), p1: 0.22, p2: E.lerp(0.5, 0), col: mixc(STEEL, BLUE, 0.35), col2: BLUE, life: wind, inten: 0.85 });
      const h = pt(c, e.u, 'handL');
      if (h) shape(c, { kind: Kind.Glow, layer: 'add', x: h.x, z: h.z + 0.03, y: h.y, w: E.lerp(6, 30, E.in), col: STEEL, col2: BLUE, life: wind, inten: 0.9 });
      c.sound('charge', 0.3, 0.9);
      return;
    }
    // Oath of the Wall: the sky answers, the sword gathers light above him
    c.dir.darken(0.3, wind, 1.0, 0.5);
    c.dir.zoom(1.06, p.x, p.z, wind, 0.6, 0.4);
    const f = c.facing(e.u);
    c.vfx.burst({ x: p.x + f.fx * 0.5, z: p.z + f.fz * 0.5, y: 3, n: 14, speed: [0, 0.2], up: [-2.2, -1.2], life: [0.4, 0.7], size: [1, 2], colors: [WHITE, GOLD, GOLD2], kind: 'spark', radius: 0.3, inten: 1.6 });
    c.vfx.light({ follow: e.u, x: 0, z: 0, y: 2, col: GOLD, r: 3, i: E.lerp(0, 0.4, E.in), life: wind });
    c.sound('holy', 0.45, 0.75);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    if (e.variant !== 1) { cut(c, e.u, e.target); return; }
    const t = chest(c, e.target);
    if (!t) return;
    // shield bash: a flat blue-white crack, no slash
    shape(c, { kind: Kind.Shock, layer: 'add', x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(8, 40, E.out), p1: 0.35, p2: E.lerp(0, 1, E.in), col: WHITE, col2: BLUE, life: 0.2, inten: 1.6 });
    c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 8, speed: [1.5, 3], up: [0.5, 2], life: [0.2, 0.35], size: [1, 2], colors: [WHITE, STEEL, BLUE], kind: 'spark', gravity: 5, inten: 1.5 });
    c.dir.hitstop(0.05);
    c.dir.shake(1.5, 0.1);
    c.sound('clang', 0.5, 0.85);
  },

  fx: {
    oathParry(c, e) {
      ghostShield(c, e.u, e.target, 0.32);
      const s = chest(c, e.u), p = c.pos(e.u);
      if (!s || !p) return;
      const f = c.facing(e.u);
      const at = { x: s.x + f.fx * 0.35, z: s.z + f.fz * 0.35 + 0.06, y: s.y };
      shape(c, { kind: Kind.Sparkle, layer: 'add', x: at.x, z: at.z, y: at.y, w: E.lerp(30, 4, E.out), col: WHITE, col2: GOLD, life: 0.18, inten: 2 });
      c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 10, speed: [1.5, 3.5], up: [0.5, 2.5], dir: Math.atan2(f.fz, f.fx), spread: 1.4, life: [0.15, 0.3], size: [1, 1], colors: [WHITE, GOLD], kind: 'spark', gravity: 6, inten: 1.8 });
      c.sound('clang', 0.55, 1.15);
      c.sound('shield', 0.2, 1.3);
    },

    shieldBash() {},

    aegisSlam(c, e) {
      const x = e.x, z = e.z, R = (e.data.r ?? 1.5) * PPU * 1.3;
      c.dir.shake(3, 0.2);
      c.dir.hitstop(0.05);
      c.dir.shock(x, z, 0.5, 6, 0.4);
      ring(c, x, z, STEEL, BLUE, R * 2, 0.35, { thick: 0.12, inten: 1.3 });
      groundRing(c, x, z, STEEL, DEEP, R * 1.7, 0.5, { thick: 0.12, delay: 0.05 });
      shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0.01, w: R * 1.4, col: DEEP, col2: BLUE, alpha: E.fadeOut(0.5), life: 1.6, p1: 0.5, e3: x * 7 + z });
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(R * 0.6, R * 1.5, E.out), p1: 0.5, p2: 4, col: GOLD, col2: GOLD2, alpha: E.fadeOut(0.3), life: 0.7, inten: 1.1 });
      dust(c, x, z, 10, { radius: 0.6, speed: [1, 2.4] });
      debris(c, x, z, 0.1, ['rockA', 'rockB', 'rockC'], 6, { speed: [1, 2.5], up: [2, 4] });
      c.vfx.light({ x, z, y: 0.6, col: STEEL, r: 2.5, i: E.lerp(0.6, 0), life: 0.4 });
      c.sound('quake', 0.5, 1.1);
      c.sound('shield', 0.35, 0.9);
    },

    oathOfTheWall(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      const f = c.facing(e.u);
      const sx = p.x + f.fx * 0.5, sz = p.z + f.fz * 0.5 + 0.04;
      const dur = e.data.dur ?? 4, R = (e.data.r ?? 2.5) * PPU * 1.2;
      oathSword(c, e.u, sx, sz, dur);
      later(c, 0.16, () => {
        c.dir.shake(4, 0.25);
        c.dir.hitstop(0.06);
        c.dir.shock(sx, sz, 0.8, 7, 0.5);
        ring(c, sx, sz, GOLD, GOLD2, R * 2.2, 0.45, { thick: 0.1, inten: 1.2 });
        ring(c, sx, sz, STEEL, BLUE, R * 1.6, 0.55, { thick: 0.08, delay: 0.08, inten: 1 });
        dust(c, sx, sz, 14, { radius: 0.5, speed: [1.5, 3.5] });
        c.vfx.burst({ x: sx, z: sz, y: 0.3, n: 24, speed: [1, 4], up: [1, 4], life: [0.3, 0.7], size: [1, 2], colors: [WHITE, GOLD, GOLD2], kind: 'spark', gravity: 6, inten: 1.7 });
        c.sound('boom', 0.5, 0.8);
        c.sound('holy', 0.5, 1.0);
      });
      // the oath circle: a golden ward with turning runes for the duration
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, x: sx, z: sz, y: 0.02, w: E.lerp(R * 0.4, R * 1.8, E.out), p1: 0.35, p2: 3, rot: (k) => k * 1.5, col: GOLD, col2: GOLD2, alpha: E.fadeInOut(0.08, 0.85), life: dur, inten: 0.8, delay: 0.16 });
      shape(c, { kind: Kind.Ring, layer: 'add', flat: true, x: sx, z: sz, y: 0.03, w: R * 1.9, p1: 1.4, p2: 0.4, col: GOLD, col2: GOLD2, alpha: E.fadeInOut(0.06, 0.85), life: dur, inten: 0.45, delay: 0.16 });
      c.vfx.light({ x: sx, z: sz, y: 1.2, col: GOLD, r: 4, i: E.lerp(0.45, 0.12, E.out), life: dur, delay: 0.16, flicker: 0.1 });
    },

    oathBond(c, e) {
      // a gold chain of light from the sword to each sworn ally, then a shield flash on them
      const a = chest(c, e.u), b = chest(c, e.target);
      if (!a || !b) return;
      beam(c, a, b, { col: WHITE, col2: GOLD, h: E.lerp(5, 1, E.in), life: 0.35, delay: 0.2, inten: 1.6, noise: 0.2 });
      later(c, 0.3, () => {
        const q = chest(c, e.target);
        if (!q) return;
        shape(c, { kind: Kind.Ring, layer: 'add', follow: e.target, x: 0, z: 0.04, y: q.y - (c.pos(e.target)?.y ?? 0), w: E.lerp(10, 34, E.out), p1: 1.4, p2: E.lerp(0.2, 1), col: GOLD, col2: BLUE, life: 0.35, inten: 1.3 });
      });
    },
  },

  hit(c, e) {
    if (e.dtype !== 'phys') return false;
    const t = chest(c, e.u);
    if (!t) return false;
    shape(c, { kind: Kind.Sparkle, layer: 'add', x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 24 : 12, 2, E.out), col: WHITE, col2: GOLD, life: 0.12, inten: 1.6, depthBias: 220 });
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.45 : 0.22, 0.95 + h1(e.t) * 0.15);
    return true;
  },
};

export default fx;
