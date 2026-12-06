/**
 * Shared default visuals: spawn, generic wind-ups and impacts, hit sparks,
 * heals, shields, statuses, deaths, motion trails, class-trait and augment fx,
 * and the default projectile. Hero files override any of these with bespoke
 * choreography; these must still look good on their own.
 */
import { Kind, type DrawItem } from '../../render/renderer';
import { GROUND } from '../../render/proj';
import { E, hexc, mixc, type C3, type FxOut } from '../vfx';
import type { Battle } from '../../sim/battle';
import { DT } from '../../sim/battle';
import { HEROES } from '../../data/heroes';
import type { ActEv, DmgEv, FxCtx, FxEv, P3, ProjDraw } from './api';

const WHITE: C3 = [1, 1, 1];
const GOLD: C3 = hexc('#ffd36a');
const GOLD2: C3 = hexc('#ff8a2a');
const HEAL: C3 = hexc('#7dff9a');
const HEAL2: C3 = hexc('#2fae6a');
const SHIELD: C3 = hexc('#bfe8ff');
const SHIELD2: C3 = hexc('#4f8fe0');
const BLOOD: C3 = hexc('#ff4a5a');
const BLOOD2: C3 = hexc('#8a1430');
const ICE: C3 = hexc('#c9f4ff');
const STAR3: C3 = hexc('#9ef6ff');
const STAR3B: C3 = hexc('#3a6cff');
const ICE2: C3 = hexc('#5fb4ec');
const FIRE: C3 = hexc('#ffb347');
const FIRE2: C3 = hexc('#e2401c');
const VOID: C3 = hexc('#c58aff');
const VOID2: C3 = hexc('#5a2a9e');
const TOX: C3 = hexc('#5fd42e');
const TOX2: C3 = hexc('#1f5a12');
const TEAM: [C3, C3] = [hexc('#6fd3ff'), hexc('#ff6b6b')];

const chest = (c: FxCtx, uid: number): P3 | null => c.point(uid, 'chest') ?? (c.pos(uid) ? { ...c.pos(uid)!, y: c.pos(uid)!.y + 0.9 } : null);
const headOf = (c: FxCtx, uid: number): P3 | null => {
  const p = c.pos(uid);
  if (!p) return null;
  const h = c.point(uid, 'head');
  return h ? { x: h.x, z: h.z, y: h.y + 0.35 } : { x: p.x, z: p.z, y: p.y + 1.7 };
};
const isRanged = (c: FxCtx, uid: number) => {
  const h = c.hero(uid);
  return h ? HEROES[h].stats.range > 1 : false;
};
const screenAng = (fx: number, fz: number) => Math.atan2(fz * GROUND, fx);

/** quick ground ring that expands */
function ring(c: FxCtx, x: number, z: number, col: C3, col2: C3, size: number, life: number, opts: { delay?: number; thick?: number; layer?: 'add' | 'ground' } = {}) {
  c.vfx.shape({ kind: Kind.Shock, layer: opts.layer ?? 'add', flat: true, x, z, y: 0.02, w: E.lerp(size * 0.25, size, E.out), p1: opts.thick ?? 0.18, p2: E.lerp(0, 1, E.in), col, col2, life, delay: opts.delay, inten: 1.6, e3: x * 3.1 + z });
}

function sparkBurst(c: FxCtx, p: P3, cols: C3[], n: number, speed = 3, opts: { up?: [number, number]; size?: [number, number]; kind?: 'spark' | 'square' | 'glow' | 'star' | 'ember' | 'shard'; gravity?: number; life?: [number, number]; dir?: number; spread?: number } = {}) {
  c.vfx.burst({ x: p.x, z: p.z, y: p.y, n, speed: [speed * 0.4, speed], up: opts.up ?? [-1, 2.5], life: opts.life ?? [0.18, 0.42], size: opts.size ?? [1, 2], colors: cols, kind: opts.kind ?? 'spark', gravity: opts.gravity ?? 5, drag: 3, dir: opts.dir, spread: opts.spread, inten: 2 });
}

function puff(c: FxCtx, x: number, z: number, n: number, col: C3 = [0.78, 0.72, 0.66], size: [number, number] = [3, 6]) {
  c.vfx.burst({ x, z, y: 0.12, n, speed: [0.6, 1.6], up: [0.2, 0.7], life: [0.35, 0.7], size, colors: [col, mixc(col, [0.4, 0.38, 0.4], 0.5)], kind: 'smoke', drag: 4, additive: false, radius: 0.15 });
}

// ------------------------------------------------------------------ projectiles

const defaultProj: ProjDraw = {
  arc: 0.12,
  fly(c, p, dt) {
    const [a, b] = c.colors(p.src);
    c.vfx.shape({ kind: Kind.Orb, x: p.x, z: p.z, y: p.y, w: 7, col: mixc(a, WHITE, 0.3), col2: b, life: dt * 1.01, inten: 2.2 });
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: p.y, w: 18, col: a, col2: b, life: dt * 1.01, inten: 1.2, p1: 1.8 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.016) {
      p.mem.tr = 0;
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.3], up: [-0.1, 0.3], life: [0.15, 0.3], size: [1, 2], colors: [a, b], kind: 'square' });
    }
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: a, r: 1.4, i: 0.9, life: dt * 1.01 });
  },
  land(c, p) {
    const [a, b] = c.colors(p.src);
    const at = { x: p.x, z: p.z, y: p.y };
    c.vfx.shape({ kind: Kind.Glow, x: at.x, z: at.z, y: at.y, w: E.lerp(10, 26, E.out), col: a, col2: b, life: 0.18, inten: 2, alpha: E.fadeOut(0.3) });
    sparkBurst(c, at, [WHITE, a, b], 7, 2.6);
  },
};

const arrowProj: ProjDraw = {
  arc: 0.06,
  fly(c, p, dt) {
    const [a, b] = c.colors(p.src);
    c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z, y: p.y, w: 12, h: 3, rot: p.ang, col: mixc(a, WHITE, 0.5), col2: b, life: dt * 1.01, p2: 0.2, inten: 1.8 });
    c.vfx.shape({ kind: Kind.Square, layer: 'fx', x: p.x, z: p.z, y: p.y, w: 6, h: 1, rot: p.ang, col: [0.95, 0.92, 0.85], life: dt * 1.01 });
  },
  land: defaultProj.land,
};

// ------------------------------------------------------------------ named (trait + augment) fx

const named: Record<string, (c: FxCtx, e: FxEv) => void> = {
  // ---- elemental reactions between two heroes (sim: Battle.elemental / shatter in damage)
  shatter(c, e) {
    const t = chest(c, e.target), p = c.pos(e.target);
    if (!t || !p) return;
    c.vfx.shape({ kind: Kind.Glow, x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(16, 48, E.out), col: WHITE, col2: ICE2, alpha: E.fadeOut(0.15), life: 0.28, inten: 2.2 });
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.05, y: t.y, w: E.lerp(10, 40, E.outBack), rot: 0.4, col: WHITE, col2: ICE, alpha: E.fadeOut(0.3), life: 0.32, inten: 1.8 });
    c.vfx.burst({ x: p.x, z: p.z, y: t.y, n: 26, speed: [1.6, 4.2], up: [0.5, 3.2], life: [0.35, 0.75], size: [2, 4], colors: [WHITE, ICE, ICE2], kind: 'shard', gravity: 9, drag: 1.5 });
    sparkBurst(c, t, [WHITE, ICE], 10, 3.5, { kind: 'star', gravity: 0, life: [0.2, 0.4] });
    ring(c, p.x, p.z, ICE, ICE2, 70, 0.35, { thick: 0.14 });
    c.vfx.light({ x: p.x, z: p.z, y: 1, col: ICE, r: 2.4, i: 2, life: 0.2 });
    c.dir.shake(1.6, 0.1);
    c.sound('ice', 0.7, 1.35);
    c.sound('crit', 0.4, 1.5);
  },
  melt(c, e) {
    const t = chest(c, e.target), p = c.pos(e.target);
    if (!t || !p) return;
    const STEAM: C3 = [0.9, 0.93, 0.97];
    c.vfx.shape({ kind: Kind.Glow, x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(14, 44, E.out), col: mixc(FIRE, WHITE, 0.4), col2: ICE2, alpha: E.fadeOut(0.2), life: 0.35, inten: 1.8 });
    // steam: a soft column of white puffs boiling off the body
    c.vfx.burst({ x: p.x, z: p.z, y: 0.5, n: 16, speed: [0.3, 1.1], up: [1.2, 2.6], life: [0.6, 1.1], size: [4, 8], colors: [STEAM, [0.75, 0.8, 0.88]], kind: 'smoke', drag: 2.5, additive: false, radius: 0.3, gravity: -0.5 });
    sparkBurst(c, t, [WHITE, FIRE, ICE], 12, 3, { kind: 'ember', up: [0.5, 3] });
    ring(c, p.x, p.z, FIRE, ICE2, 56, 0.32, { thick: 0.12 });
    c.vfx.light({ x: p.x, z: p.z, y: 1, col: mixc(FIRE, ICE, 0.5), r: 2.2, i: 1.6, life: 0.25 });
    c.sound('fire', 0.55, 1.3);
    c.sound('ice', 0.35, 0.8);
  },
  blight(c, e) {
    const p = c.pos(e.target), t = chest(c, e.target);
    if (!p || !t) return;
    const TOX: C3 = hexc('#b6ff5a'), TOX2: C3 = hexc('#3e8a1e');
    c.vfx.shape({ kind: Kind.Glow, x: t.x, z: t.z + 0.04, y: t.y * 0.7, w: E.lerp(16, 50, E.out), col: mixc(TOX, FIRE, 0.35), col2: TOX2, alpha: E.fadeOut(0.2), life: 0.35, inten: 1.1 });
    ring(c, p.x, p.z, TOX, TOX2, 110, 0.45, { thick: 0.12 });
    ring(c, p.x, p.z, FIRE, FIRE2, 80, 0.35, { thick: 0.1, delay: 0.05 });
    c.vfx.burst({ x: p.x, z: p.z, y: 0.6, n: 22, speed: [1.2, 3.4], up: [0.5, 2.5], life: [0.4, 0.8], size: [2, 4], colors: [TOX, mixc(TOX, FIRE, 0.5), TOX2], kind: 'square', gravity: 4, drag: 2 });
    c.vfx.burst({ x: p.x, z: p.z, y: 0.2, n: 10, speed: [0.5, 1.4], up: [0.3, 1], life: [0.5, 0.9], size: [4, 7], colors: [[0.55, 0.7, 0.35], [0.3, 0.42, 0.2]], kind: 'smoke', drag: 3, additive: false, radius: 0.3 });
    c.vfx.light({ x: p.x, z: p.z, y: 0.8, col: TOX, r: 2.6, i: 1.3, life: 0.3 });
    c.dir.shake(2, 0.14);
    c.sound('boom', 0.5, 1.4);
  },
  rally(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    ring(c, p.x, p.z, GOLD, GOLD2, 200, 0.5, { thick: 0.12 });
    c.vfx.burst({ x: p.x, z: p.z, y: 1.4, n: 14, speed: [0.5, 2], up: [0.5, 2], life: [0.4, 0.7], size: [1, 2], colors: [WHITE, GOLD, GOLD2], kind: 'star' });
    c.sound('powerup', 0.4, 1.1);
  },
  huntMark(c, e) {
    const t = chest(c, e.target), p = c.pos(e.target);
    if (!t || !p) return;
    c.vfx.shape({ kind: Kind.Ring, follow: e.target, x: 0, z: 0.05, y: t.y - p.y + 0.9, w: E.lerp(30, 14, E.outBack), p1: 1, col: hexc('#ff5a4a'), col2: hexc('#8a1a1a'), alpha: E.fadeOut(0.7), life: 4, inten: 1.2 });
    c.vfx.shape({ kind: Kind.Sparkle, follow: e.target, x: 0, z: 0.06, y: t.y - p.y + 0.9, w: 8, rot: 0.78, col: WHITE, col2: hexc('#ff5a4a'), alpha: E.fadeOut(0.7), life: 4, inten: 1.2 });
    c.sound('stun', 0.25, 1.6);
  },
  ironWill(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Ring, follow: e.u, x: 0, z: 0, y: 0.04, flat: true, w: 44, p1: 1.2, col: hexc('#c8d0e0'), col2: hexc('#4a5070'), alpha: E.fadeInOut(0.05, 0.9), life: 10, inten: 0.8 });
  },
  lastStand(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const R: C3 = hexc('#ff3a3a'), R2: C3 = hexc('#6a0a0a');
    ring(c, p.x, p.z, R, R2, 70, 0.5);
    c.vfx.shape({ kind: Kind.Flame, follow: e.u, x: 0, z: 0.03, y: 0.8, w: 34, h: 56, col: R, col2: R2, alpha: E.fadeOut(0.4), life: 1.2, inten: 0.8 });
    c.dir.shake(1.2, 0.15);
    c.sound('roar', 0.35, 1.2);
  },
  spellblade(c, e) {
    const t = c.point(e.u, 'tip') ?? chest(c, e.u);
    if (!t) return;
    const [a, b] = c.colors(e.u);
    c.vfx.shape({ kind: Kind.Glow, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(10, 26, E.out), col: mixc(a, WHITE, 0.4), col2: b, alpha: E.fadeOut(0.4), life: 0.5, inten: 1.0 });
    c.sound('powerup', 0.25, 1.6);
  },
  spellbladeHit(c, e) {
    const t = chest(c, e.target);
    if (!t) return;
    const [a, b] = c.colors(e.u);
    c.vfx.shape({ kind: Kind.Runes, x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(14, 36, E.out), p1: 2, p2: 1, col: mixc(a, WHITE, 0.3), col2: b, alpha: E.fadeOut(0.3), life: 0.3, inten: 1.3 });
    sparkBurst(c, t, [WHITE, a, b], 6, 2.2);
  },
  divineShield(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    for (const s of [-1, 1]) c.vfx.shape({ kind: Kind.Feather, follow: e.u, x: s * 0.4, z: 0, y: 1.1, w: 22, h: 8, rot: s < 0 ? Math.PI + 0.5 : -0.5, flip: s < 0, col: WHITE, col2: GOLD, alpha: E.fadeInOut(0.1, 0.6), life: 0.9, inten: 1.3 });
    c.vfx.shape({ kind: Kind.Orb, follow: e.u, x: 0, z: 0.03, y: 0.85, w: E.lerp(30, 58, E.outBack), col: GOLD, col2: GOLD2, alpha: E.fadeInOut(0.1, 0.5), life: 0.7, inten: 0.3 });
    c.sound('shield', 0.4, 1.3);
  },
  bloodMoon(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const R: C3 = hexc('#ff3a5a'), R2: C3 = hexc('#5a0a1a');
    for (const u of c.battle.units) if (u.alive && u.team === c.team(e.u)) c.vfx.shape({ kind: Kind.Glow, follow: u.uid, x: 0, z: 0.02, y: 0.8, w: E.lerp(20, 40, E.out), col: R, col2: R2, alpha: E.fadeOut(0.4), life: 0.9, inten: 0.5 });
    c.sound('dark', 0.35, 1.1);
  },
  doubleStrike(c, e) {
    const t = chest(c, e.target);
    if (!t) return;
    const [a] = c.colors(e.u);
    c.vfx.shape({ kind: Kind.Slash, x: t.x, z: t.z, y: t.y, w: 30, rot: -0.6, p1: E.lerp(0, 1, E.out), p2: 2.4, e0: 0.32, col: WHITE, col2: a, life: 0.16 });
    c.vfx.shape({ kind: Kind.Slash, x: t.x, z: t.z, y: t.y, w: 30, rot: 2.5, p1: E.lerp(0, 1, E.out), p2: 2.4, e0: 0.32, col: WHITE, col2: a, life: 0.16, delay: 0.06 });
    c.sound('slash', 0.5, 1.3);
  },
  bladeWave(c, e) {
    const fx = e.data.fx ?? 0, fz = e.data.fz ?? -1;
    const ang = screenAng(fx, fz);
    const [a, b] = c.colors(e.u);
    c.vfx.shape({ kind: Kind.Slash, x: (k) => e.x + fx * k * 3.2, z: (k) => e.z + fz * k * 3.2, y: 0.6, w: 40, rot: ang, p1: 0.62, p2: 2.2, e0: 0.4, col: mixc(a, WHITE, 0.4), col2: b, alpha: E.fadeOut(0.6), life: 0.45 });
    c.sound('whoosh', 0.6, 1.1);
  },
  echo(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const [a, b] = c.colors(e.u);
    c.vfx.shape({ kind: Kind.Runes, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.03, w: E.lerp(30, 46, E.out), p1: 2.2, p2: 4, col: a, col2: b, alpha: E.fadeOut(0.5), life: 0.6 });
    c.vfx.burst({ x: p.x, z: p.z, y: 0.2, n: 14, speed: [0, 0.2], up: [1.5, 3], life: [0.4, 0.7], size: [1, 2], colors: [WHITE, a, b], kind: 'star', radius: 0.5 });
    c.sound('chime', 0.4, 1.2);
  },
  oracleWard(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    // a ward glyph under the feet and a soft shell, not a white ring per unit (the trait shields a whole team at once)
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, flat: true, x: 0, z: 0.01, y: 0.03, w: E.lerp(22, 38, E.out), p1: 3, p2: 2, col: SHIELD, col2: SHIELD2, alpha: E.fadeOut(0.5), life: 0.6, inten: 0.9 });
    c.vfx.shape({ kind: Kind.Glow, follow: e.u, x: 0, z: 0.02, y: 0.8, w: E.lerp(18, 40, E.out), h: E.lerp(24, 50, E.out), col: SHIELD, col2: SHIELD2, alpha: E.fadeOut(0.2), life: 0.35, inten: 0.45 });
    sparkBurst(c, { x: p.x, z: p.z, y: 0.9 }, [WHITE, SHIELD], 4, 1.2, { kind: 'star', gravity: 0 });
    wardSound(c);
  },
  oracleHeal(c, e) {
    const a = chest(c, e.u), b = chest(c, e.target);
    if (!a || !b) return;
    c.vfx.shape({ kind: Kind.Beam, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2, w: Math.hypot(b.x - a.x, (b.z - a.z) * GROUND) * 30 + 6, h: 5, rot: Math.atan2((b.z - a.z) * GROUND - (b.y - a.y) * 0.82, b.x - a.x), col: HEAL, col2: HEAL2, p2: 0.6, alpha: E.fadeOut(0.3), life: 0.35 });
  },
  fatesGrace(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z, y: 3, w: 120, h: 18, rot: Math.PI / 2, col: GOLD, col2: GOLD2, p2: 0.5, alpha: E.fadeOut(0.4), life: 0.9 });
    ring(c, p.x, p.z, GOLD, GOLD2, 70, 0.6);
    c.vfx.light({ x: p.x, z: p.z, y: 1.5, col: GOLD, r: 3, i: E.lerp(2.2, 0), life: 0.9 });
    c.dir.flash(GOLD, 0.25, 0.25);
    c.sound('holy', 0.8);
  },
  augHeal(c, e) {
    const p = c.pos(e.u);
    if (p) { ring(c, p.x, p.z, HEAL, HEAL2, 44, 0.45); c.vfx.burst({ x: p.x, z: p.z, y: 0.3, n: 16, speed: [0, 0.3], up: [1.2, 2.6], life: [0.5, 0.9], size: [1, 2], colors: [WHITE, HEAL, HEAL2], kind: 'star', radius: 0.45 }); }
  },
  guardianAngel(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    for (const s of [-1, 1]) c.vfx.shape({ kind: Kind.Feather, follow: e.u, x: s * 0.45, z: 0, y: 1.2, w: 26, h: 9, rot: s < 0 ? Math.PI + 0.5 : -0.5, flip: s < 0, col: WHITE, col2: GOLD, alpha: E.fadeInOut(0.1, 0.8), life: 1.6, inten: 1.4 });
    named.fatesGrace(c, e);
  },
  lightningStrike(c, e) {
    const t = c.pos(e.target);
    if (!t) return;
    c.vfx.shape({ kind: Kind.Lightning, x: t.x, z: t.z, y: 2.6, w: 110, h: 18, rot: Math.PI / 2, p1: 2, col: hexc('#e6f2ff'), col2: hexc('#6a8cff'), life: 0.16, e3: t.x * 7 });
    c.vfx.light({ x: t.x, z: t.z, y: 1, col: hexc('#9fb8ff'), r: 3, i: 2.5, life: 0.12 });
    sparkBurst(c, { ...t, y: 0.3 }, [WHITE, hexc('#9fb8ff')], 10, 3.5);
    c.dir.shake(2, 0.12);
    c.sound('zap', 0.6);
  },
  arc(c, e) {
    const a = chest(c, e.u), b = chest(c, e.target);
    if (!a || !b) return;
    const dx = b.x - a.x, dy = (b.z - a.z) * GROUND - (b.y - a.y) * 0.82;
    c.vfx.shape({ kind: Kind.Lightning, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2, w: Math.hypot(dx, dy) * 30 + 4, h: 14, rot: Math.atan2(dy, dx), p1: 1, col: hexc('#e6f2ff'), col2: hexc('#6a8cff'), life: 0.14, e3: a.x * 5 + b.z });
    c.sound('zap', 0.4, 1.3);
  },
  bounce(c, e) { named.arc(c, e); },
  titanMax(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    ring(c, p.x, p.z, GOLD, GOLD2, 60, 0.5);
    c.vfx.shape({ kind: Kind.Glow, follow: e.u, x: 0, z: 0, y: 0.9, w: E.lerp(30, 70, E.out), col: GOLD, col2: GOLD2, alpha: E.fadeOut(0.3), life: 0.5 });
    c.sound('powerup', 0.6);
  },
  bloodlust(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Flame, follow: e.u, x: 0, z: 0, y: 1, w: 34, h: 50, col: BLOOD, col2: BLOOD2, alpha: E.fadeInOut(0.1, 0.5), life: 0.8, e3: 3 });
    c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.4, n: 14, speed: [0, 0.4], up: [1.5, 3], life: [0.3, 0.6], size: [1, 2], colors: [BLOOD, BLOOD2], kind: 'ember', radius: 0.4 });
    c.sound('roar', 0.5);
  },
  quake(c, e) {
    c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: e.x, z: e.z, y: 0, w: 80, p1: 9, p2: 1, col: hexc('#ffb070'), col2: hexc('#5a3020'), inten: E.lerp(2, 0), alpha: E.fadeOut(0.6), life: 1.2, e3: e.x * 13 });
    ring(c, e.x, e.z, hexc('#e8c9a0'), hexc('#7a5a40'), 90, 0.45, { thick: 0.3 });
    puff(c, e.x, e.z, 12, [0.75, 0.66, 0.55], [3, 7]);
    c.dir.shake(4, 0.25);
    c.dir.shock(e.x, e.z, 0.6);
    c.sound('quake', 0.8);
  },
  aegis(c, e) {
    ring(c, e.x, e.z, SHIELD, SHIELD2, 120, 0.6, { thick: 0.12 });
    c.vfx.shape({ kind: Kind.Runes, layer: 'ground', flat: true, x: e.x, z: e.z, y: 0, w: E.lerp(60, 130, E.out), p1: 1, p2: 4, col: SHIELD, col2: SHIELD2, inten: 1.5, alpha: E.fadeOut(0.5), life: 0.9 });
    c.sound('shield', 0.7, 0.8);
  },
  undying(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Vortex, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.02, w: 48, p1: 3, p2: 4, col: BLOOD, col2: BLOOD2, alpha: E.fadeInOut(0.1, 0.8), life: (e.data.dur ?? 4) });
    c.sound('dark', 0.6);
  },
  corpseBlast(c, e) {
    c.vfx.shape({ kind: Kind.Glow, x: e.x, z: e.z, y: 0.5, w: E.lerp(20, 80, E.out), col: VOID, col2: VOID2, alpha: E.fadeOut(0.2), life: 0.35, inten: 2.2 });
    ring(c, e.x, e.z, VOID, VOID2, 90, 0.4);
    c.vfx.burst({ x: e.x, z: e.z, y: 0.5, n: 24, speed: [1.5, 4], up: [0, 3], life: [0.3, 0.6], size: [1, 3], colors: [WHITE, VOID, VOID2], kind: 'shard', gravity: 6 });
    c.dir.shake(3, 0.2);
    c.sound('boom', 0.7, 1.2);
  },
  prismBeam(c, e) {
    const fx = e.data.fx ?? 0, fz = e.data.fz ?? -1;
    const len = 6;
    const dx = fx * len, dz = fz * len;
    const sy = dz * GROUND;
    const cols: C3[] = [hexc('#ff6a8a'), hexc('#ffd36a'), hexc('#7dff9a'), hexc('#6fd3ff'), hexc('#c58aff')];
    cols.forEach((col, i) => c.vfx.shape({ kind: Kind.Beam, x: e.x + dx / 2, z: e.z + dz / 2, y: 0.9 + (i - 2) * 0.05, w: Math.hypot(dx, sy) * 30, h: 7, rot: Math.atan2(sy, dx), col: mixc(col, WHITE, 0.3), col2: col, p2: 0.5, alpha: E.fadeOut(0.4), life: 0.55, delay: i * 0.02 }));
    c.dir.flash(WHITE, 0.15, 0.15);
    c.sound('beam', 0.7);
  },
};

function namedFallback(c: FxCtx, e: FxEv) {
  const f = named[e.name];
  if (f) return f(c, e);
  const p = e.u >= 0 ? chest(c, e.u) : { x: e.x, z: e.z, y: 0.6 };
  if (!p) return;
  const [a, b] = e.u >= 0 ? c.colors(e.u) : [WHITE, GOLD];
  c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: p.y, w: E.lerp(12, 34, E.out), col: a, col2: b, alpha: E.fadeOut(0.2), life: 0.35 });
  sparkBurst(c, p, [WHITE, a, b], 8, 2, { kind: 'star', gravity: 0 });
}

// ------------------------------------------------------------------ status visuals

const STATUS_ONCE: Record<string, (c: FxCtx, uid: number, dur: number) => void> = {
  stun(c, uid) {
    const h = headOf(c, uid);
    if (h) sparkBurst(c, h, [WHITE, GOLD], 8, 1.6, { kind: 'star', gravity: 0 });
    c.sound('stun', 0.4);
  },
  freeze(c, uid) {
    const p = c.pos(uid);
    if (!p) return;
    c.vfx.burst({ x: p.x, z: p.z, y: 0.8, n: 16, speed: [1, 2.6], up: [0, 2], life: [0.3, 0.6], size: [1, 3], colors: [WHITE, ICE, ICE2], kind: 'shard', gravity: 5 });
    ring(c, p.x, p.z, ICE, ICE2, 46, 0.35);
    c.sound('ice', 0.5);
  },
  knockup(c, uid) {
    const p = c.pos(uid);
    if (p) puff(c, p.x, p.z, 7);
  },
  root(c, uid) {
    const p = c.pos(uid);
    if (!p) return;
    c.vfx.burst({ x: p.x, z: p.z, y: 0.05, n: 10, speed: [0.2, 0.8], up: [1, 2.4], life: [0.3, 0.5], size: [1, 2], colors: [hexc('#b6f07a'), hexc('#3d7a2a')], kind: 'square', gravity: 4, radius: 0.35 });
  },
  burn(c, uid) {
    const p = chest(c, uid);
    if (p) c.vfx.burst({ x: p.x, z: p.z, y: p.y - 0.4, n: 8, speed: [0, 0.5], up: [0.8, 2], life: [0.3, 0.6], size: [1, 2], colors: [WHITE, FIRE, FIRE2], kind: 'ember', radius: 0.3 });
  },
  bleed(c, uid) {
    const p = chest(c, uid);
    if (p) sparkBurst(c, p, [BLOOD, BLOOD2], 6, 1.5, { kind: 'square', gravity: 7 });
  },
  silence(c, uid) {
    const h = headOf(c, uid);
    if (h) sparkBurst(c, h, [VOID, VOID2], 6, 1, { kind: 'square', gravity: 0 });
  },
  mark(c, uid) {
    const h = headOf(c, uid);
    if (h) c.vfx.shape({ kind: Kind.Runes, x: h.x, z: h.z, y: h.y, w: E.lerp(30, 14, E.out), p1: 3, p2: 2, col: BLOOD, col2: BLOOD2, life: 0.3 });
  },
  timestop(c, uid) {
    const p = c.pos(uid);
    if (p) sparkBurst(c, { ...p, y: 0.9 }, [WHITE, hexc('#c8d0ff')], 6, 1, { kind: 'star', gravity: 0 });
  },
};

/** one shield flourish per unit per moment: a trait ward and its shield event used to stack two rings */
const shieldAt = new Map<number, number>();
function shieldRing(c: FxCtx, uid: number) {
  const t = shieldAt.get(uid);
  if (t !== undefined && Math.abs(c.time - t) < 0.12) return false;
  shieldAt.set(uid, c.time);
  if (shieldAt.size > 64) shieldAt.clear();
  return true;
}
/** and one shield chime per moment, however many allies get warded */
let shieldSndT = -1;
function wardSound(c: FxCtx) {
  if (Math.abs(c.time - shieldSndT) < 0.1) return;
  shieldSndT = c.time;
  c.sound('shield', 0.45);
}

function put(out: FxOut, layer: 'add' | 'fx', kind: number, x: number, z: number, y: number, w: number, h: number, col: C3, col2: C3, o: { a?: number; rot?: number; p1?: number; p2?: number; e3?: number; inten?: number; flat?: boolean; bias?: number } = {}) {
  const cam = out.cam;
  const sx = cam.sx(x), sy = cam.sy(z, y);
  const item: DrawItem = {
    i: {
      x: Math.round(sx - w / 2), y: Math.round(sy - h / 2), w: Math.round(w), h: Math.round(h), kind,
      col: [col[0], col[1], col[2], o.a ?? 1], col2: [col2[0], col2[1], col2[2], 1], rot: o.rot ?? 0,
      p1: o.p1 ?? 0, p2: o.p2 ?? 0, e3: o.e3 ?? 0, inten: o.inten ?? 1.5, depth: cam.depth(z, 45 + (o.bias ?? 0)),
    },
  };
  (layer === 'add' ? out.add : out.fx).push(item);
}

/**
 * star identity: 3-star heroes stand in a slow radiant pool with motes spiralling up, 2-stars shed an
 * occasional gold glint. Kept faint so a full 10v10 board doesn't glitter.
 */
function starAura(c: FxCtx, out: FxOut, units: { key: number; star: number; x: number; z: number; y: number; alpha: number; dead: boolean }[]) {
  const T = c.time;
  for (const u of units) {
    if (u.dead || u.alpha < 0.3 || u.star < 2) continue;
    if (u.star >= 3) {
      const pulse = 0.5 + 0.5 * Math.sin(T * 2.2 + u.key);
      put(out, 'add', Kind.Glow, u.x, u.z + 0.01, u.y + 0.04, 40, 14, STAR3, STAR3B, { p1: 1.6, inten: 0.55 + pulse * 0.25, flat: true });
      for (let i = 0; i < 3; i++) {
        const k = (T * 0.45 + i / 3 + u.key * 0.13) % 1;
        const a = (i / 3) * Math.PI * 2 + T * 1.4;
        put(out, 'add', Kind.Sparkle, u.x + Math.cos(a) * 0.32 * (1 - k * 0.4), u.z + Math.sin(a) * 0.12 + 0.02, u.y + 0.1 + k * 1.6, 5, 5, i ? STAR3 : GOLD, STAR3B, { inten: 1.3 * (1 - k), bias: Math.sin(a) > 0 ? 6 : -6 });
      }
    } else {
      const k = (T * 0.35 + u.key * 0.29) % 1;
      if (k < 0.5) put(out, 'add', Kind.Sparkle, u.x + Math.sin(u.key * 7 + Math.floor(T * 0.35 + u.key * 0.29) * 2.3) * 0.25, u.z + 0.02, u.y + 0.3 + k * 2.2, 4, 4, GOLD, GOLD2, { inten: 1.1 * (1 - k * 2) });
    }
  }
}

function statusDraw(c: FxCtx, out: FxOut, battle: Battle, posFn: (uid: number) => P3 | null) {
  const T = c.time;
  for (const u of battle.units) {
    if (!u.alive) continue;
    const p = posFn(u.uid);
    if (!p) continue;
    const hy = p.y + 1.75;
    // shield bubble
    const sh = u.shield;
    if (sh > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(T * 5 + u.uid);
      put(out, 'add', Kind.Ring, p.x, p.z + 0.02, p.y + 0.85, 46, 50, SHIELD, SHIELD2, { p1: 1, p2: 0.45 + pulse * 0.25, inten: 1.1 });
    }
    if (u.has('stun') || u.has('knockup')) {
      for (let i = 0; i < 3; i++) {
        const a = T * 5 + (i * Math.PI * 2) / 3;
        put(out, 'add', Kind.Sparkle, p.x + Math.cos(a) * 0.32, p.z + Math.sin(a) * 0.32, hy + Math.sin(a) * 0.05, 7, 7, WHITE, GOLD, { inten: 1.6, bias: Math.sin(a) > 0 ? 4 : -4 });
      }
    }
    if (u.has('freeze')) {
      // crystal casing
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + u.uid;
        put(out, 'fx', Kind.Square, p.x + Math.cos(a) * 0.32, p.z + Math.sin(a) * 0.2 + 0.05, p.y + 0.25 + (i % 2) * 0.35, 4, 12 + (i % 3) * 4, ICE, ICE2, { rot: 0.3 * Math.cos(a), bias: Math.sin(a) > 0 ? 6 : -6 });
      }
      put(out, 'add', Kind.Glow, p.x, p.z, p.y + 0.8, 30, 42, ICE, ICE2, { p1: 2.6, inten: 0.45 });
    }
    if (u.has('chill') || u.has('slow')) {
      for (let i = 0; i < 2; i++) {
        const k = (T * 0.8 + u.uid * 0.3 + i * 0.5) % 1;
        put(out, 'add', Kind.Square, p.x + Math.sin(u.uid + T + i * 2.4) * 0.3, p.z, p.y + 0.3 + k * 1.2, 1, 2, ICE, ICE2, { inten: 1.4 * (1 - k * 0.6) });
      }
    }
    if (u.has('poison')) {
      // venom: green bubbles rising off the body (the fuel for a Blight)
      for (let i = 0; i < 3; i++) {
        const k = (T * 0.9 + u.uid * 0.37 + i / 3) % 1;
        const sz = k < 0.55 ? 3 : 2;
        const bx = p.x + Math.sin(u.uid * 3 + i * 2.1 + T * 1.3) * 0.3;
        const by = p.y + 0.3 + k * 1.3;
        put(out, 'fx', Kind.Square, bx, p.z + 0.03, by, sz, sz, TOX, TOX2, { a: k > 0.85 ? 0.5 : 1 });
        put(out, 'add', Kind.Glow, bx, p.z + 0.03, by, 5, 5, TOX2, TOX2, { p1: 2, inten: 0.35 * (1 - k) });
      }
    }
    if (u.has('burn')) {
      for (let i = 0; i < 2; i++) put(out, 'add', Kind.Flame, p.x + (i ? 0.18 : -0.15), p.z + 0.02, p.y + 0.35 + i * 0.25, 10, 14, FIRE, FIRE2, { e3: u.uid * 3 + i, inten: 1.6 });
    }
    if (u.has('bleed')) {
      const k = (T * 1.6 + u.uid * 0.41) % 1;
      put(out, 'fx', Kind.Square, p.x + 0.12, p.z + 0.02, p.y + 0.9 - k * 0.8, 1, 2, BLOOD, BLOOD2);
    }
    if (u.has('root')) {
      put(out, 'add', Kind.Ring, p.x, p.z, p.y + 0.03, 34, Math.round(34 * GROUND), hexc('#b6f07a'), hexc('#3d7a2a'), { p1: 2, p2: 0.2, inten: 1.2 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        put(out, 'fx', Kind.Feather, p.x + Math.cos(a) * 0.3, p.z + Math.sin(a) * 0.18, p.y + 0.3, 6, 14, hexc('#6fae4a'), hexc('#2e5a22'), { rot: Math.PI / 2 + Math.cos(a) * 0.4, bias: Math.sin(a) > 0 ? 6 : -6 });
      }
    }
    if (u.has('mark')) {
      put(out, 'add', Kind.Runes, p.x, p.z, hy + 0.15, 16, 16, BLOOD, BLOOD2, { p1: 2, p2: 2, inten: 1.5 });
    }
    if (u.has('silence')) {
      put(out, 'add', Kind.Square, p.x, p.z, hy + 0.1, 8, 2, VOID, VOID2, { rot: 0.785 });
      put(out, 'add', Kind.Square, p.x, p.z, hy + 0.1, 8, 2, VOID, VOID2, { rot: -0.785 });
    }
    if (u.has('taunt')) {
      const k = (T * 1.2 + u.uid * 0.2) % 1;
      put(out, 'add', Kind.Ring, p.x, p.z, p.y + 0.03, 20 + k * 20, (20 + k * 20) * GROUND, BLOOD, BLOOD2, { p1: 1, p2: k, inten: 1.2 });
    }
    if (u.has('timestop')) {
      put(out, 'add', Kind.Runes, p.x, p.z, p.y + 0.9, 30, 30, hexc('#e0e6ff'), hexc('#8890c8'), { p1: 0, p2: 2, inten: 1 });
    }
  }
}

// ------------------------------------------------------------------ the default fx set

export const commonFx = {
  /** battle start: each unit beams down onto its hex */
  spawn(c: FxCtx, uid: number, team: 0 | 1) {
    const p = c.pos(uid);
    if (!p) return;
    const col = TEAM[team];
    const d = 0.05 + ((uid * 0.137) % 1) * 0.35;
    c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z + 0.01, y: 2.4, w: 100, h: E.lerp(14, 0, E.in), rot: Math.PI / 2, col: mixc(col, WHITE, 0.3), col2: col, p2: 0.4, life: 0.4, delay: d, inten: 1.0 });
    ring(c, p.x, p.z, mixc(col, WHITE, 0.4), col, 50, 0.45, { delay: d + 0.05 });
    c.vfx.burst({ x: p.x, z: p.z, y: 0.1, n: 8, speed: [0.2, 1], up: [0.8, 2], life: [0.3, 0.6], size: [1, 2], colors: [WHITE, col], kind: 'square', radius: 0.3, delay: d + 0.05 });
  },

  /**
   * the battle is decided: every survivor of the winning side hurls a comet at the losers' camp (TFT-style
   * "player damage" made physical). Mine streak into the enemy gate crystal, theirs crash down toward my dock.
   * Bigger stars throw bigger comets; landings stagger into a drum roll.
   */
  survivorStrike(c: FxCtx, from: { uid: number; star: number }[], to: { x: number; z: number; y: number }, team: 0 | 1) {
    const col = TEAM[team], hot = mixc(col, WHITE, 0.3), deep = mixc(col, [0, 0, 0], 0.45);
    const n = from.length;
    from.forEach((s, i) => {
      const p0 = chest(c, s.uid);
      if (!p0) return;
      const delay = 0.45 + i * Math.max(0.06, 0.32 / Math.max(1, n)) * 1.6;
      const fly = 0.5 + ((i * 0.618) % 1) * 0.12;
      const sp = (((i * 0.37) % 1) - 0.5) * 1.4;
      const tx = to.x + sp, tz = to.z + Math.abs(sp) * 0.15, ty = to.y;
      const arcH = 1.6 + ((i * 0.53) % 1) * 0.8;
      const big = s.star >= 3 ? 1.5 : s.star === 2 ? 1.2 : 1;
      let landed = false, launched = false;
      const at = (k: number) => {
        const e = k * k * 0.55 + k * 0.45;
        return { x: p0.x + (tx - p0.x) * e, z: p0.z + (tz - p0.z) * e, y: p0.y + (ty - p0.y) * e + Math.sin(Math.PI * Math.min(1, k * 1.08)) * arcH };
      };
      let cur = at(0), prev = at(0);
      c.vfx.run({
        life: delay + fly + 0.05,
        update(dt, k) {
          const lt = k * (delay + fly + 0.05) - delay;
          if (lt < 0) return;
          if (!launched) {
            launched = true;
            c.vfx.burst({ x: p0.x, z: p0.z, y: p0.y, n: 6, speed: [0.3, 1], up: [0.5, 1.5], life: [0.2, 0.4], size: [1, 2], colors: [WHITE, hot], kind: 'star', inten: 1.4 });
            if (i % 2 === 0) c.sound('whoosh', 0.12, 1.5 + (i % 4) * 0.08);
          }
          prev = cur;
          cur = at(Math.min(1, lt / fly));
          if (lt < fly) c.vfx.burst({ x: cur.x, z: cur.z, y: cur.y, n: 1, speed: [0, 0.15], up: [0, 0.2], life: [0.2, 0.35], size: [1, 2 * big], colors: [hot, col, deep], kind: 'glow', drag: 3, inten: 1.3 });
          if (!landed && lt >= fly) {
            landed = true;
            c.vfx.burst({ x: tx, z: tz, y: ty, n: Math.round(8 * big), speed: [0.6, 2], up: [0.4, 2], life: [0.25, 0.5], size: [1, 2], colors: [WHITE, hot, col], kind: 'square', gravity: 3, inten: 1.5 });
            c.vfx.shape({ kind: Kind.Glow, x: tx, z: tz + 0.02, y: ty, w: E.lerp(10, 30 * big, E.out), col: hot, col2: col, alpha: E.fadeOut(0.3), life: 0.25, inten: 0.9 });
            c.vfx.light({ x: tx, z: tz + 0.4, y: ty + 0.4, col, r: 2, i: E.lerp(1.2, 0), life: 0.3 });
            if (i === 0 || i === n - 1 || i % 3 === 0) c.dir.shake(i === n - 1 ? 2 : 1, 0.12);
            c.sound(i === n - 1 ? 'boom' : 'hit', i === n - 1 ? 0.3 : 0.16, 1.1 + (i % 5) * 0.06);
            if (i === n - 1) {
              ring(c, tx, tz, hot, col, 70, 0.4, { thick: 0.2 });
              if (team === 1) c.dir.flash(hexc('#ff4a4a'), 0.12, 0.25);
            }
          }
        },
        draw(out, k) {
          const lt = k * (delay + fly + 0.05) - delay;
          if (lt < 0 || lt >= fly) return;
          const cam = out.cam;
          const ang = Math.atan2(cam.sy(cur.z, cur.y) - cam.sy(prev.z, prev.y), cam.sx(cur.x) - cam.sx(prev.x));
          put(out, 'fx', Kind.Beam, cur.x, cur.z, cur.y, 16 * big, 3 * big, mixc(hot, WHITE, 0.5), col, { rot: ang, p2: 0, inten: 1.3, bias: 400 });
          put(out, 'add', Kind.Glow, cur.x, cur.z, cur.y, 22 * big, 12 * big, hot, col, { rot: ang, p1: 1.6, inten: 0.7, bias: 400 });
        },
      });
    });
  },

  /** battle won: the winning side's top damage dealer gets a gold spotlight */
  mvp(c: FxCtx, uid: number) {
    const p = c.pos(uid);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Beam, follow: uid, x: 0, z: 0.01, y: 2.6, w: 110, h: E.lerp(4, 20, E.out), rot: Math.PI / 2, col: hexc('#fff4c8'), col2: GOLD, p2: 0.35, alpha: E.fadeInOut(0.15, 0.6), life: 1.6, inten: 0.7 });
    c.vfx.shape({ kind: Kind.Glow, follow: uid, x: 0, z: 0.02, y: 0.05, flat: true, w: E.lerp(20, 60, E.out), col: GOLD, col2: GOLD2, alpha: E.fadeInOut(0.15, 0.6), life: 1.6, inten: 0.8 });
    c.vfx.burst({ follow: uid, x: 0, z: 0, y: 0.2, n: 18, speed: [0, 0.3], up: [1, 2.6], life: [0.6, 1.2], size: [1, 2], colors: [WHITE, GOLD, GOLD2], kind: 'star', radius: 0.45, delay: 0.1 });
    c.vfx.light({ x: p.x, z: p.z, y: 1.4, col: GOLD, r: 3, i: 1.6, life: 1.4 });
    c.sound('chime', 0.4, 1.2);
  },

  act(c: FxCtx, e: ActEv) {
    const p = c.pos(e.u);
    if (!p) return;
    const [a, b] = c.colors(e.u);
    if (e.slot === 'cast' || e.slot === 'special') {
      const dur = Math.max(0.2, (e.impact - e.t) * DT);
      const big = e.slot === 'special';
      c.vfx.shape({ kind: Kind.Runes, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(big ? 20 : 12, big ? 64 : 40, E.outBack), p1: big ? 2.5 : 1.6, p2: big ? 4 : 3, col: a, col2: b, alpha: E.fadeOut(0.85), life: dur + 0.25, inten: 1.5 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.1, n: big ? 22 : 10, speed: [0, 0.2], up: [1, 2.6], life: [0.3, 0.7], size: [1, 2], colors: [WHITE, a, b], kind: 'square', radius: big ? 0.7 : 0.45 });
      c.vfx.light({ follow: e.u, x: 0, z: 0, y: 0.8, col: a, r: big ? 3 : 2, i: big ? 1.6 : 1, life: dur + 0.2 });
      c.sound(big ? 'charge' : 'cast', big ? 0.7 : 0.45);
    }
  },

  impact(c: FxCtx, e: ActEv) {
    const [a, b] = c.colors(e.u);
    if (e.slot === 'attack') {
      if (isRanged(c, e.u)) { c.sound('shoot', 0.35, 0.9 + ((e.t * 7) % 5) * 0.04); return; }
      const t = chest(c, e.target), s = c.pos(e.u);
      if (!t || !s) return;
      const ang = Math.atan2((t.z - s.z) * GROUND, t.x - s.x);
      const flip = e.variant % 2 === 1;
      c.vfx.shape({ kind: Kind.Slash, x: t.x - (t.x - s.x) * 0.25, z: t.z - (t.z - s.z) * 0.25, y: t.y, w: 34, rot: ang + (flip ? Math.PI : 0), flip, p1: E.lerp(0.05, 1, E.out), p2: 2.6, e0: 0.3, col: mixc(a, WHITE, 0.55), col2: b, life: 0.16, inten: 1.8 });
      c.sound('slash', 0.4, 0.9 + ((e.t * 7) % 5) * 0.05);
      return;
    }
    const tgt = e.target >= 0 ? chest(c, e.target) : chest(c, e.u);
    if (!tgt) return;
    const big = e.slot === 'special';
    c.vfx.shape({ kind: Kind.Glow, x: tgt.x, z: tgt.z, y: tgt.y, w: E.lerp(16, big ? 90 : 48, E.out), col: a, col2: b, alpha: E.fadeOut(0.25), life: big ? 0.5 : 0.3, inten: 2 });
    ring(c, tgt.x, tgt.z, a, b, big ? 110 : 60, big ? 0.55 : 0.35);
    sparkBurst(c, tgt, [WHITE, a, b], big ? 24 : 12, big ? 4.5 : 3, { kind: 'shard' });
    c.vfx.light({ x: tgt.x, z: tgt.z, y: 1, col: a, r: big ? 4 : 2.5, i: 2, life: 0.3 });
    if (big) { c.dir.shake(4, 0.3); c.dir.shock(tgt.x, tgt.z, 0.7); }
    c.sound(big ? 'boom' : 'spell', big ? 0.9 : 0.6);
  },

  /** every special: brief camera push + world dim so the moment reads */
  specialFlourish(c: FxCtx, e: ActEv) {
    const p = c.pos(e.u);
    if (!p) return;
    const [a, b] = c.colors(e.u);
    const wind = Math.max(0.25, (e.impact - e.t) * DT);
    c.dir.zoom(1.14, p.x, p.z, Math.min(0.25, wind * 0.5), wind * 0.6, 0.45);
    c.dir.darken(0.35, 0.15, wind, 0.4);
    c.vfx.shape({ kind: Kind.Beam, follow: e.u, x: 0, z: 0.01, y: 2.2, w: 90, h: E.lerp(4, 12, E.out), rot: Math.PI / 2, col: mixc(a, WHITE, 0.2), col2: b, p2: 0.6, alpha: E.fadeOut(0.5), life: wind + 0.15, inten: 0.9 });
    c.vfx.shape({ kind: Kind.Sparkle, follow: e.u, x: 0, z: 0.02, y: 1.4, w: E.lerp(4, 30, E.outBack), col: WHITE, col2: a, alpha: E.fadeOut(0.6), life: 0.35, inten: 2.5 });
  },

  hit(c: FxCtx, e: DmgEv) {
    const t = chest(c, e.u);
    if (!t) return;
    const at = { x: t.x + (((e.t * 13) % 7) - 3) * 0.03, z: t.z + 0.02, y: t.y + (((e.t * 11) % 5) - 2) * 0.06 };
    if (e.dtype === 'magic') {
      const [a, b] = e.src >= 0 ? c.colors(e.src) : [VOID, VOID2];
      c.vfx.shape({ kind: Kind.Glow, x: at.x, z: at.z, y: at.y, w: E.lerp(8, 22, E.out), col: a, col2: b, alpha: E.fadeOut(0.2), life: 0.2 });
      sparkBurst(c, at, [WHITE, a, b], e.amount > 300 ? 10 : 5, 2.2, { kind: 'star', gravity: 1 });
    } else if (e.dtype === 'true') {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(6, 20, E.out), col: WHITE, col2: hexc('#ffe9b0'), alpha: E.fadeOut(0.3), life: 0.22, inten: 2.4 });
      sparkBurst(c, at, [WHITE, hexc('#ffe9b0')], 6, 2.8);
    } else {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 26 : 14, 4, E.out), col: WHITE, col2: GOLD, life: 0.1, inten: 2.4 });
      sparkBurst(c, at, [WHITE, GOLD, GOLD2], e.crit ? 12 : 5, e.crit ? 4 : 2.8);
    }
    if (e.crit) {
      c.vfx.shape({ kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 40, rot: -0.7, p1: E.lerp(0, 1, E.out), p2: 2.2, e0: 0.25, col: WHITE, col2: GOLD2, life: 0.14 });
      c.dir.hitstop(0.045);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.6);
    }
  },

  heal(c: FxCtx, uid: number, amount: number) {
    const p = c.pos(uid);
    if (!p || amount < 8) return;
    const n = Math.min(10, 2 + Math.floor(amount / 80));
    c.vfx.burst({ x: p.x, z: p.z, y: 0.3, n, speed: [0, 0.15], up: [0.9, 1.8], life: [0.4, 0.8], size: [2, 3], colors: [WHITE, HEAL, HEAL2], kind: 'star', radius: 0.35, inten: 1.6 });
    if (amount > 150) c.vfx.shape({ kind: Kind.Glow, follow: uid, x: 0, z: 0, y: 0.8, w: E.lerp(20, 44, E.out), col: HEAL, col2: HEAL2, alpha: E.fadeOut(0.2), life: 0.35, inten: 1.2 });
  },

  shield(c: FxCtx, uid: number, _amount: number) {
    if (!shieldRing(c, uid)) return;
    c.vfx.shape({ kind: Kind.Ring, follow: uid, x: 0, z: 0.02, y: 0.85, w: E.lerp(26, 40, E.outBack), h: E.lerp(28, 44, E.outBack), p1: 1, p2: E.lerp(0.15, 0.8, E.in), col: mixc(WHITE, SHIELD, 0.45), col2: SHIELD2, life: 0.3 });
    c.vfx.burst({ follow: uid, x: 0, z: 0, y: 0.9, n: 3, speed: [0.6, 1.2], up: [-0.5, 1], life: [0.2, 0.4], size: [1, 2], colors: [WHITE, SHIELD], kind: 'star' });
    wardSound(c);
  },

  status(c: FxCtx, uid: number, kind: string, dur: number) {
    STATUS_ONCE[kind]?.(c, uid, dur);
  },

  death(c: FxCtx, uid: number) {
    const p = c.pos(uid);
    if (!p) return;
    const team = c.team(uid);
    const col = team === -1 ? WHITE : TEAM[team];
    const [a] = c.colors(uid);
    puff(c, p.x, p.z, 12, [0.55, 0.52, 0.58], [4, 8]);
    c.vfx.burst({ x: p.x, z: p.z, y: 0.7, n: 18, speed: [0.6, 2.2], up: [0.5, 3], life: [0.4, 0.9], size: [1, 2], colors: [WHITE, a, col], kind: 'square', gravity: 3, radius: 0.25, delay: 0.25 });
    // soul wisp rises
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: E.lerp(0.8, 3.2, E.in), w: E.lerp(16, 6), col: mixc(col, WHITE, 0.5), col2: col, alpha: E.fadeOut(0.5), life: 1.1, delay: 0.35, inten: 1.8 });
    ring(c, p.x, p.z, col, mixc(col, [0, 0, 0], 0.5), 56, 0.5, { delay: 0.3 });
    c.sound('death', 0.55);
  },

  revive(c: FxCtx, uid: number) {
    const p = c.pos(uid);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z + 0.01, y: 2.8, w: 120, h: E.lerp(30, 0, E.in), rot: Math.PI / 2, col: hexc('#fff4d0'), col2: GOLD, p2: 0.6, life: 0.8, inten: 2.2 });
    ring(c, p.x, p.z, GOLD, GOLD2, 80, 0.6);
    c.vfx.burst({ x: p.x, z: p.z, y: 0.2, n: 30, speed: [0, 0.4], up: [1.5, 4], life: [0.5, 1], size: [1, 3], colors: [WHITE, GOLD, GOLD2], kind: 'star', radius: 0.5 });
    c.vfx.light({ x: p.x, z: p.z, y: 1.2, col: GOLD, r: 4, i: 2.4, life: 0.8 });
    c.dir.flash(hexc('#fff2c0'), 0.35, 0.3);
    c.sound('holy', 0.9);
  },

  motion(c: FxCtx, uid: number, kind: string) {
    const p = c.pos(uid);
    if (!p) return;
    const u = c.battle.byId.get(uid);
    const m = u?.motion;
    const [a, b] = c.colors(uid);
    if (kind === 'dash' || kind === 'pull') {
      puff(c, p.x, p.z, 5);
      const dur = m ? (m.end - m.start) * DT : 0.25;
      c.vfx.run({
        life: dur,
        update: () => {
          const q = c.pos(uid);
          if (q) c.vfx.burst({ x: q.x, z: q.z, y: 0.8, n: 1, speed: [0, 0.2], up: [0, 0.3], life: [0.12, 0.22], size: [2, 4], colors: [a, b], kind: 'glow', radius: 0.3 });
        },
      });
      c.sound('whoosh', 0.45);
    } else if (kind === 'leap') {
      puff(c, p.x, p.z, 6);
      if (m) {
        const land = (m.end - m.start) * DT;
        c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: m.tx, z: m.tz, y: 0.02, w: E.lerp(10, 60, E.out), p1: 0.25, p2: E.lerp(0, 1, E.in), col: [0.9, 0.85, 0.75], col2: [0.5, 0.45, 0.4], life: 0.35, delay: land });
        c.vfx.burst({ x: m.tx, z: m.tz, y: 0.12, n: 10, speed: [0.8, 2], up: [0.2, 0.8], life: [0.35, 0.7], size: [3, 6], colors: [[0.8, 0.74, 0.66], [0.5, 0.47, 0.45]], kind: 'smoke', drag: 4, additive: false, delay: land });
      }
      c.sound('jump', 0.4);
    } else if (kind === 'blink') {
      c.vfx.shape({ kind: Kind.Vortex, x: p.x, z: p.z, y: 0.9, w: E.lerp(30, 0, E.in), p1: 3, p2: 3, col: a, col2: b, life: 0.3 });
      sparkBurst(c, { ...p, y: 0.9 }, [WHITE, a, b], 10, 2, { kind: 'star', gravity: 0 });
      if (m) {
        c.vfx.shape({ kind: Kind.Vortex, x: m.tx, z: m.tz, y: 0.9, w: E.lerp(0, 30, E.out), p1: 3, p2: 3, col: a, col2: b, alpha: E.fadeOut(0.5), life: 0.3, delay: (m.end - m.start) * DT });
      }
      c.sound('blink', 0.5);
    }
  },

  named: namedFallback,

  projectiles: {
    default: defaultProj,
    arrow: arrowProj,
  } as Record<string, ProjDraw>,

  statusDraw,
  starAura,
};
