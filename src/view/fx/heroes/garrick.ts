/**
 * Garrick, the Dawnshield — Sun. Gold-white crescents, a ghostly kite shield
 * for the bash, a blazing comet charge and the Oathkeeper's Stand: a giant
 * spectral greatsword falls from the sky, plants itself and raises a dome of
 * dawn light.
 */
import type { HeroFx } from '../api';
import { DT } from '../../../sim/battle';
import {
  ASSETS, Kind, E, hexc, mixc, WHITE, GROUND, PPU, type C3, type FxCtx, type P3,
  chest, head, pt, sang, shape, sheet, drawSpr, quad, sprFx, debris, groundRing, dust, later, alive, h1, clamp01,
} from './_kitA';
import { vexArc } from './vex';

const SUN: C3 = hexc('#ffcf5a');
const SUN2: C3 = hexc('#ff8a2a');
const HOT: C3 = hexc('#fff2b0');
const EMBER: C3 = hexc('#e2501c');
const DEEP: C3 = hexc('#a83a10');

const swing = new Map<number, number>();
/** where each Garrick's greatsword is planted (set at wind-up) */
const plants = new Map<number, P3>();

/** golden sword glint travelling up the blade before a swing */
function glint(c: FxCtx, uid: number, delay: number, big = false) {
  let t = -delay;
  c.vfx.run({
    life: delay + 0.16,
    update: (dt) => { t += dt; },
    draw: (out) => {
      if (t < 0) return;
      const p = pt(c, uid, 'tip');
      if (!p) return;
      const k = t / 0.16;
      const s = (big ? 15 : 10) * Math.sin(Math.PI * Math.min(1, k));
      quad(out, 'add', Kind.Sparkle, p.x, p.z + 0.02, p.y, s, s, WHITE, SUN, { inten: 1.92 });
    },
  });
}

function sunSlash(c: FxCtx, uid: number, target: number) {
  const t = chest(c, target), s = chest(c, uid);
  if (!t || !s) return;
  const n = (swing.get(uid) ?? 0) + 1;
  swing.set(uid, n);
  const flip = n % 2 === 1;
  const ang = sang(s, t);
  const tilt = (n % 4 < 2 ? 0.35 : -0.25) * (flip ? -1 : 1);
  const at = { x: t.x - (t.x - s.x) * 0.22, z: t.z - (t.z - s.z) * 0.22 + 0.03, y: t.y };
  const rot = ang + tilt + (flip ? Math.PI : 0);
  // main dawn crescent + trailing ember crescent
  shape(c, { kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 40, rot, flip, p1: E.lerp(0.05, 1, E.out), p2: 2.5, e0: 0.36, col: mixc(SUN, WHITE, 0.6), col2: SUN2, life: 0.17, inten: 2.1 });
  shape(c, { kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 30, rot: rot + (flip ? 0.25 : -0.25), flip, p1: E.lerp(0.0, 1, E.out), p2: 2.2, e0: 0.22, col: SUN, col2: EMBER, life: 0.17, delay: 0.035, inten: 1.6 });
  // dawn motes flung along the swing
  const dir = Math.atan2(t.z - s.z, t.x - s.x) + (flip ? 1.2 : -1.2);
  c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 6, speed: [1.5, 3.5], up: [0.2, 2], dir, spread: 1.2, life: [0.2, 0.42], size: [1, 2], colors: [WHITE, SUN, SUN2], kind: 'spark', gravity: 4, drag: 3, inten: 1.56 });
  c.vfx.light({ x: at.x, z: at.z, y: at.y, col: SUN, r: 1.3, i: E.lerp(0.32, 0.0), life: 0.18 });
  c.sound('slash', 0.42, 0.95 + (n % 3) * 0.06);
}

/** the dome of dawn light (radius in world units) */
function dome(c: FxCtx, uid: number, x: number, z: number, R: number, dur: number, swordAt: P3) {
  const S = sheet(c);
  let t = 0;
  let fade = 1;
  let lastPulse = 0;
  const W = R * 2 * PPU;
  c.vfx.run({
    life: dur + 0.6,
    update: (dt) => {
      t += dt;
      // collapse early if Garrick falls
      if (!alive(c, uid) && t > 0.3) fade = Math.max(0, fade - dt * 3);
      else if (t > dur) fade = Math.max(0, 1 - (t - dur) / 0.5);
      if (fade <= 0) return;
      // rising dawn motes inside the dome
      if (c.vfx.rand() < 0.5 * fade) {
        const a = c.vfx.rand() * Math.PI * 2, r = Math.sqrt(c.vfx.rand()) * R * 0.95;
        c.vfx.burst({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.9, y: 0.1, n: 1, speed: [0, 0.1], up: [0.5, 1.1], life: [0.6, 1.1], size: [1, 1], colors: [HOT, SUN, SUN2], kind: 'square', inten: 1.4 });
      }
      // heartbeat pulse every 0.5 s (matches the sim's burn / shelter ticks)
      if (t - lastPulse >= 0.5 && t < dur) {
        lastPulse = t;
        shape(c, { kind: Kind.Ring, layer: 'add', flat: true, x, z, y: 0.03, w: E.lerp(12, W * 0.98, E.out), p1: 1, p2: E.lerp(0.1, 1, E.in), col: HOT, col2: SUN, life: 0.45, inten: 1.2 });
      }
    },
    draw: (out) => {
      if (fade <= 0) return;
      const grow = E.outBack(clamp01(t / 0.35));
      const w = W * grow;
      const shimmer = 0.5 + 0.5 * Math.sin(t * 6);
      // the dome silhouette: an ellipse whose top is the dome's crown and whose bottom is its front rim
      quad(out, 'add', Kind.Ring, x, z, 0, w, w * 0.8, mixc(SUN, WHITE, 0.3), SUN2, { p1: 2, p2: 0.3 + 0.4 * (1 - fade) + shimmer * 0.15, inten: 0.95, bias: -20 });
      // faint inner shell (dithered) and crown highlight
      quad(out, 'add', Kind.Glow, x, z, 0.2, w * 0.98, w * 0.78, SUN, DEEP, { a: 0.14 * fade, p1: 0.8, inten: 0.22, bias: -30 });
      quad(out, 'add', Kind.Ring, x, z, 0, w * 0.72, w * 0.56, HOT, SUN, { p1: 1, p2: 0.75 + shimmer * 0.2, inten: 0.6, bias: -25 });
      // ground: rotating sun-rune circle
      quad(out, 'add', Kind.Runes, x, z, 0.02, w * 0.95, w * 0.95 * GROUND, SUN, SUN2, { a: 0.55 * fade, p1: 0.35, p2: 3, inten: 0.75, floor: true });
      // planted greatsword keeps glowing, then dissolves
      if (S) {
        const r = S.r.greatsword;
        const sink = 0.74;
        const flick = 0.85 + 0.15 * Math.sin(t * 13);
        quad(out, 'add', Kind.Glow, swordAt.x, swordAt.z - 0.02, 0.7, 24, 40, SUN, SUN2, { a: fade, p1: 1.8, inten: 0.6 * flick });
        drawSpr(out, S.tex, r, swordAt.x, swordAt.z, 0, { reveal: sink, alpha: fade, inten: 1.05, layer: 'fx', bias: 2 });
      }
    },
  });
  c.vfx.light({ x, z, y: 1.2, col: SUN, r: E.lerp(R * 1.4, R * 1.1), i: E.lerp(0.32, 0.14, E.out), life: dur, flicker: 0.15 });
}

const garrick: HeroFx = {
  assets: ASSETS,

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      glint(c, e.u, Math.max(0, wind - 0.14), e.variant === 1);
      return;
    }
    const p = c.pos(e.u);
    if (!p) return;
    if (e.slot === 'cast') {
      // Bulwark Charge wind-up: the ghost shield forms in front, sunfire gathers at his feet
      const f = c.facing(e.u);
      sprFx(c, 'ghostShield', wind + 0.05, (k) => {
        const q = c.pos(e.u);
        if (!q) return null;
        return { x: q.x + f.fx * 0.35, z: q.z + f.fz * 0.35 + 0.05, y: q.y + 0.85, anchor: 'center', layer: 'add', alpha: Math.min(1, k * 2.5) * 0.9, inten: 0.6 + k * 0.8, flash: k > 0.85 ? 1 : 0 };
      });
      shape(c, { kind: Kind.Shock, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.02, w: E.lerp(44, 16, E.in), p1: 0.25, p2: E.lerp(0.6, 0), col: SUN, col2: SUN2, life: wind, inten: 1.4 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.1, n: 10, speed: [0, 0.2], up: [1.2, 2.4], life: [0.3, 0.5], size: [1, 2], colors: [HOT, SUN, SUN2], kind: 'ember', radius: 0.4 });
      c.vfx.light({ follow: e.u, x: 0, z: 0, y: 0.7, col: SUN, r: 1.6, i: E.lerp(0.09, 0.36), life: wind });
      c.sound('charge', 0.35, 1.2);
      return;
    }
    // Oathkeeper's Stand wind-up: the greatsword descends from the sky
    const f = c.facing(e.u);
    const sx = p.x + f.fx * 0.45, sz = p.z + f.fz * 0.45 + 0.04;
    sprFx(c, 'greatsword', wind, (k) => {
      // hover-descend, then plunge on the last 12%
      const y = k < 0.82 ? 3.6 - k * 1.2 : (3.6 - 0.82 * 1.2) * (1 - E.in((k - 0.82) / 0.18));
      const flick = 0.8 + 0.2 * Math.sin(k * 40);
      return { x: sx, z: sz, y, layer: 'fx', alpha: Math.min(1, k * 3), inten: 0.9 + k * 0.25 * flick, flash: k > 0.9 ? 0.25 : 0 };
    });
    // motes spiral in toward the falling blade
    c.vfx.burst({ x: sx, z: sz, y: 1.6, n: 20, speed: [0.1, 0.4], up: [-0.6, 0.3], life: [0.5, wind], size: [1, 2], colors: [WHITE, SUN, SUN2], kind: 'square', radius: 1.6, swirl: 1.6, inten: 1.4 });
    c.vfx.light({ x: sx, z: sz, y: 2.5, col: SUN, r: 2.2, i: E.lerp(0.09, 0.45), life: wind });
    c.sound('charge', 0.6, 0.85);
    plants.set(e.u, { x: sx, z: sz, y: 0 });
  },

  impact(c, e) {
    if (e.slot === 'attack') {
      if (e.variant === 1) { c.sound('whoosh', 0.4, 0.8); return; } // shieldBash fx draws the bash
      sunSlash(c, e.u, e.target);
      return;
    }
    if (e.slot === 'cast') c.sound('whoosh', 0.6, 0.8);
  },

  fx: {
    shieldBash(c, e) {
      const t = chest(c, e.target), s = chest(c, e.u);
      if (!t || !s) return;
      const at = { x: s.x + (t.x - s.x) * 0.62, z: s.z + (t.z - s.z) * 0.62 + 0.05, y: (s.y + t.y) / 2 };
      const dx = t.x - s.x, dz = t.z - s.z;
      sprFx(c, 'ghostShield', 0.32, (k) => ({ x: at.x + dx * 0.15 * E.out(k), z: at.z + dz * 0.15 * E.out(k), y: at.y, anchor: 'center', layer: 'add', alpha: 1 - E.in(k), flash: 0.6 - k * 3, inten: 1.15 }));
      // sun rays burst out of the impact
      c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(44, 8, E.out), col: WHITE, col2: SUN, life: 0.16, inten: 2.08 });
      shape(c, { kind: Kind.Shock, x: t.x, z: t.z + 0.02, y: t.y, w: E.lerp(10, 46, E.out), p1: 0.22, p2: E.lerp(0, 1, E.in), col: HOT, col2: SUN2, life: 0.25, inten: 1.8, e3: e.t });
      c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 12, speed: [2, 4.5], up: [-0.5, 2.5], life: [0.2, 0.4], size: [1, 2], colors: [WHITE, SUN, SUN2], kind: 'spark', gravity: 5, drag: 3, inten: 1.72 });
      c.vfx.burst({ x: t.x, z: t.z, y: t.y + 0.3, n: 5, speed: [0.6, 1.2], up: [0.5, 1.5], life: [0.35, 0.55], size: [2, 3], colors: [WHITE, SUN], kind: 'star', gravity: 1, inten: 1.56 });
      c.vfx.light({ x: t.x, z: t.z, y: t.y, col: SUN, r: 1.6, i: E.lerp(0.41, 0.0), life: 0.22 });
      c.dir.hitstop(0.05);
      c.dir.shake(2, 0.12);
      c.sound('hit', 0.6, 0.65);
      c.sound('shield', 0.35, 0.7);
    },

    garrickCharge(c, e) {
      const ax = e.x, az = e.z, bx = e.data.tx ?? e.x, bz = e.data.tz ?? e.z;
      const dur = 0.28;
      const len = Math.hypot(bx - ax, (bz - az) * GROUND) * PPU;
      const gAng = Math.atan2((bz - az) * GROUND, bx - ax);
      // scorched sun-line burnt into the ground
      c.vfx.shape({ kind: Kind.Beam, layer: 'ground', x: (ax + bx) / 2, z: (az + bz) / 2, y: 0, w: E.lerp(4, len + 10, E.out), h: 7, rot: gAng, col: SUN, col2: DEEP, p2: 0.8, inten: E.lerp(2.2, 0, E.in), alpha: E.fadeOut(0.5), life: 1.3, e3: ax });
      // comet: blazing beam that follows him, ghost shield at the front, flame wake
      let t = 0;
      const S = sheet(c);
      c.vfx.run({
        life: dur + 0.12,
        update: (dt) => {
          t += dt;
          const q = chest(c, e.u);
          if (!q || t > dur) return;
          c.vfx.burst({ x: q.x, z: q.z, y: q.y - 0.2, n: 2, speed: [0.2, 0.8], up: [0.3, 1.2], life: [0.15, 0.32], size: [1, 2], colors: [HOT, SUN, SUN2, EMBER], kind: 'square', radius: 0.25, inten: 1.1 });
        },
        draw: (out) => {
          const q = c.pos(e.u);
          if (!q) return;
          const k = Math.min(1, t / dur);
          const tail = { x: ax + (q.x - ax) * 0.15, z: az + (q.z - az) * 0.15, y: 0.8 };
          const headP = { x: q.x, z: q.z, y: 0.8 };
          const a = sang(tail, headP), L = Math.hypot((headP.x - tail.x) * PPU, (headP.z - tail.z) * PPU * GROUND);
          const fade = t > dur ? 1 - (t - dur) / 0.12 : 1;
          if (L > 2) quad(out, 'add', Kind.Beam, (tail.x + headP.x) / 2, (tail.z + headP.z) / 2, 0.8, L, 10 * fade, SUN, SUN2, { rot: a, p2: 0.7, inten: 0.9, e3: 3 });
          if (S && k < 1) drawSpr(out, S.tex, S.r.ghostShield, q.x + (bx - ax) / Math.max(0.1, Math.hypot(bx - ax, bz - az)) * 0.35, q.z + 0.06, 0.85, { anchor: 'center', layer: 'add', inten: 1.0, flash: 0.2 });
        },
      });
      // dust kicked along the path
      for (let i = 0; i < 4; i++) {
        const f = i / 3;
        dust(c, ax + (bx - ax) * f, az + (bz - az) * f, 3, { delay: f * dur, col: [0.86, 0.76, 0.6] });
      }
      // collision at the end: knock-up blast (damage lands 6 ticks later)
      later(c, 6 * DT, () => {
        const q = c.pos(e.u);
        const ex = q?.x ?? bx, ez = q?.z ?? bz;
        groundRing(c, ex, ez, HOT, SUN2, 70, 0.4, { thick: 0.28 });
        c.vfx.shape({ kind: Kind.Beam, x: ex, z: ez + 0.02, y: 1.4, w: 60, h: E.lerp(14, 0, E.in), rot: Math.PI / 2, col: HOT, col2: SUN2, p2: 0.6, life: 0.3, inten: 1.2 });
        c.vfx.burst({ x: ex, z: ez, y: 0.5, n: 16, speed: [1.5, 3.5], up: [1.5, 4], life: [0.3, 0.6], size: [1, 2], colors: [WHITE, SUN, SUN2], kind: 'spark', gravity: 6, inten: 1.56 });
        dust(c, ex, ez, 8, { speed: [1, 2.4], col: [0.86, 0.76, 0.6] });
        c.vfx.light({ x: ex, z: ez, y: 1, col: SUN, r: 2.2, i: E.lerp(0.45, 0.0), life: 0.3 });
        c.dir.hitstop(0.06);
        c.dir.shake(3, 0.2);
        c.dir.shock(ex, ez, 0.6);
        c.sound('boom', 0.55, 1.2);
        // +30 armor: the sun sigil flares on his chest
        sprFx(c, 'sunSigil', 0.55, (k) => {
          const h = chest(c, e.u);
          return h ? { x: h.x, z: h.z + 0.04, y: h.y + 0.05, anchor: 'center', layer: 'add', alpha: 1 - E.in(k), flash: 0.5 - k * 2, inten: 1.15 } : null;
        });
        c.sound('shield', 0.4, 0.9);
      });
    },

    sunDome(c, e) {
      const R = 2.5; // 2-hex radius incl. the outer cells' half width
      const plant = plants.get(e.u);
      const sw = plant ?? { x: e.x, z: e.z + 0.05, y: 0 };
      // impact of the planted blade
      c.dir.hitstop(0.08);
      c.dir.shake(4, 0.3);
      c.dir.flash(HOT, 0.1, 0.18);
      c.dir.shock(sw.x, sw.z, 1.0, 160, 0.5);
      shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x: sw.x, z: sw.z, y: 0, w: 70, p1: 9, p2: 1, col: HOT, col2: SUN2, inten: E.lerp(1.6, 0.3), alpha: E.fadeOut(0.75), life: 4, e3: sw.x * 7 });
      groundRing(c, e.x, e.z, SUN, SUN2, R * 2 * PPU * 1.05, 0.45, { thick: 0.07, from: 0.05, inten: 1.05 });
      c.vfx.shape({ kind: Kind.Beam, x: sw.x, z: sw.z + 0.02, y: 3, w: 140, h: E.lerp(12, 0, E.in), rot: Math.PI / 2, col: SUN, col2: SUN2, p2: 0.4, life: 0.35, inten: 1.2 });
      c.vfx.shape({ kind: Kind.Sparkle, x: sw.x, z: sw.z + 0.03, y: 0.5, w: E.lerp(30, 4, E.out), col: WHITE, col2: SUN, life: 0.22, inten: 1.5 });
      c.vfx.burst({ x: sw.x, z: sw.z, y: 0.3, n: 20, speed: [1.5, 4], up: [1, 4], life: [0.4, 0.8], size: [1, 2], colors: [WHITE, HOT, SUN, SUN2], kind: 'spark', gravity: 5, inten: 1.15 });
      dust(c, sw.x, sw.z, 7, { speed: [1.2, 3], col: [0.62, 0.5, 0.38], size: [3, 6], inten: 0.65 });
      c.sound('boom', 0.8, 0.9);
      c.sound('holy', 0.7, 0.9);
      dome(c, e.u, e.x, e.z, R, e.data.dur ?? 4, sw);
      // taunt tethers: every enemy caught is yanked to face him
      const u = c.battle.byId.get(e.u);
      if (u) {
        const g = chest(c, e.u);
        for (const en of c.battle.enemiesNear(u, u.col, u.row, 2)) {
          const q = chest(c, en.uid);
          if (!q || !g) continue;
          let t = 0;
          c.vfx.run({
            life: 0.5,
            update: (dt) => { t += dt; },
            draw: (out) => {
              const a = chest(c, en.uid), b = chest(c, e.u);
              if (!a || !b) return;
              const k = t / 0.5;
              const L = Math.hypot((b.x - a.x) * PPU, ((b.z - a.z) * GROUND - (b.y - a.y) * 0.82) * PPU);
              quad(out, 'add', Kind.Beam, (a.x + b.x) / 2, (a.z + b.z) / 2, (a.y + b.y) / 2, L, 5 * (1 - k), HOT, SUN2, { rot: sang(a, b), p2: 0.8, inten: 1.5, e3: en.uid });
            },
          });
          c.vfx.shape({ kind: Kind.Sparkle, x: q.x, z: q.z + 0.03, y: q.y + 0.5, w: E.lerp(18, 4, E.out), col: WHITE, col2: SUN2, life: 0.3, delay: 0.05, inten: 2 });
        }
      }
    },

    garrickVow(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      sprFx(c, 'sunSigil', 1.1, (k) => {
        const h = head(c, e.u);
        if (!h) return null;
        return { x: h.x, z: h.z + 0.03, y: h.y + 0.35 + E.out(k) * 0.25, anchor: 'center', layer: 'add', alpha: k > 0.7 ? 1 - (k - 0.7) / 0.3 : 1, flash: 0.5 - k * 4, inten: 1.2 };
      });
      c.vfx.shape({ kind: Kind.Beam, follow: e.u, x: 0, z: 0.01, y: 2.4, w: 100, h: E.lerp(16, 0, E.in), rot: Math.PI / 2, col: HOT, col2: SUN, p2: 0.4, life: 0.5, inten: 1.8 });
      groundRing(c, p.x, p.z, HOT, SUN2, 60, 0.5);
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.2, n: 18, speed: [0.2, 0.5], up: [1.4, 2.8], life: [0.45, 0.8], size: [1, 2], colors: [WHITE, SUN, SUN2], kind: 'star', radius: 0.5, swirl: 1.2, inten: 1.4 });
      c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1, col: SUN, r: 2, i: E.lerp(0.45, 0.0), life: 0.8 });
      c.sound('holy', 0.6, 1.1);
    },

    stormwheelHit() { /* drawn by Vex (event is routed by the previous chain unit) */ },
    arc: vexArc, // Vex's chain arc is routed by the previous enemy
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const j = h1(e.t * 7 + e.u);
    const at = { x: t.x + (j - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t + 3) - 0.5) * 0.25 };
    if (e.tag === 'dome') {
      // sunfire licks the taunted
      c.vfx.shape({ kind: Kind.Flame, x: at.x, z: at.z, y: at.y - 0.35, w: 10, h: 15, col: SUN, col2: EMBER, alpha: E.fadeOut(0.4), life: 0.35, e3: e.u + e.t, inten: 1.6 });
      c.vfx.burst({ x: at.x, z: at.z, y: at.y - 0.2, n: 2, speed: [0, 0.3], up: [0.8, 1.6], life: [0.3, 0.5], size: [1, 1], colors: [HOT, SUN, EMBER], kind: 'ember', inten: 1.4 });
      return true;
    }
    const crit = e.crit;
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(crit ? 30 : 16, 4, E.out), col: WHITE, col2: SUN, life: 0.12, inten: 2.0 });
    c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: crit ? 12 : 5, speed: [1.2, crit ? 4.2 : 3], up: [-0.5, 2], life: [0.15, 0.38], size: [1, 2], colors: [WHITE, SUN, SUN2], kind: 'spark', gravity: 5, drag: 3, inten: 1.56 });
    if (crit) {
      shape(c, { kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 44, rot: -0.7, p1: E.lerp(0, 1, E.out), p2: 2.2, e0: 0.3, col: WHITE, col2: SUN2, life: 0.15, inten: 2.2 });
      c.dir.hitstop(0.045);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.6);
    } else if (e.tag === 'attack') c.sound('hit', 0.3, 0.85 + (e.t % 5) * 0.05);
    return true;
  },

  idle(c, uid, _dt, out) {
    // the dawnblade catches the light now and then
    const ph = (c.time * 0.31 + uid * 0.377) % 1;
    if (ph > 0.05) return;
    const p = pt(c, uid, 'tip');
    if (!p) return;
    const s = 9 * Math.sin((ph / 0.05) * Math.PI);
    quad(out, 'add', Kind.Sparkle, p.x, p.z + 0.02, p.y, s, s, WHITE, SUN, { inten: 2 });
  },
};

void debris;
export default garrick;
