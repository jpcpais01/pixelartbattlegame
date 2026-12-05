/**
 * Astra, Starweaver — Cosmos.
 *  passive  Constellation: her three orbiting stars carry soft halos and shed stardust; every 2s each flings a small
 *           golden comet (starOrb) from its own orbit position
 *  attack   Starbolt: a spinning four-point star with a violet wake of tiny stars, bursting into stardust
 *  ability  Starlight Embrace: a rune constellation opens under her; a falling star drops onto each of the 3 healed
 *           allies, linked to her staff by a thread of light, and blooms into a golden ring
 *  special  Supernova: night falls and starlight is drawn into the star above her head while constellation lines
 *           join her allies; the star inhales, then detonates — flash, god rays, a nova ring sweeping the whole board,
 *           a starburst on every enemy and golden blessings on every ally
 */
import type { HeroFx, ProjDraw } from '../api';
import { Kind, E, hexc, mixc, WHITE, DT, chest, pt, ring, repeatFx, converge, h1, put, after, sAng, sLen, type C3, type FxCtx, type P3 } from './_kitB';

const S0: C3 = hexc('#1a1040');
const S1: C3 = hexc('#4a3aa0');
const S2: C3 = hexc('#8a6bff');
const S3: C3 = hexc('#c8b4ff');
const G1: C3 = hexc('#e0a030');
const G2: C3 = hexc('#ffcc55');
const G3: C3 = hexc('#ffe8a0');
const G4: C3 = hexc('#fff8dc');

function stardust(c: FxCtx, p: P3, n: number, spd = 1.6, cols: C3[] = [G4, G3, S3, S2]) {
  c.vfx.burst({ x: p.x, z: p.z, y: p.y, n, speed: [spd * 0.3, spd], up: [-0.6, 1.4], life: [0.3, 0.6], size: [1, 2], colors: cols, kind: 'star', gravity: 0.5, drag: 2.5, inten: 1.4 });
}

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

const starbolt: ProjDraw = {
  arc: 0.12,
  fly(c, p, dt) {
    const alt = p.id % 2 === 0;
    c.vfx.shape({ kind: Kind.Sparkle, x: p.x, z: p.z, y: p.y, w: 13, rot: c.time * 9 + p.id, col: G4, col2: alt ? S2 : G2, life: dt * 1.01, inten: 1.4 });
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: p.y, w: 16, col: alt ? S2 : G2, col2: S1, p1: 1.8, life: dt * 1.01, inten: 0.6 });
    trail(p, dt, 0.022, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.25], up: [-0.3, 0.3], life: [0.25, 0.45], size: [1, 1], colors: alt ? [S3, S2, S1] : [G3, G2, S2], kind: 'star', inten: 1.3 }));
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: alt ? S2 : G2, r: 1.2, i: 0.5, life: dt * 1.01 });
  },
  land(c, p) {
    c.vfx.shape({ kind: Kind.Sparkle, x: p.x, z: p.z + 0.05, y: p.y, w: E.lerp(16, 3, E.out), col: G3, col2: S2, life: 0.14, inten: 1.25, depthBias: 220 });
    c.vfx.shape({ kind: Kind.Ring, x: p.x, z: p.z + 0.05, y: p.y, w: E.lerp(6, 20, E.out), p1: 1, p2: E.lerp(0, 1, E.in), col: G3, col2: S2, life: 0.2, inten: 1.2, depthBias: 220 });
    stardust(c, { x: p.x, z: p.z, y: p.y }, 5, 1.8);
  },
};

const starOrb: ProjDraw = {
  arc: 0.32,
  fly(c, p, dt) {
    if (!p.mem.init) {
      p.mem.init = 1;
      const o = c.point(p.src, 'orb' + (p.data.orb ?? 0));
      if (o) { p.fx = o.x; p.fz = o.z; p.fy = o.y; p.x = o.x; p.z = o.z; p.y = o.y; }
    }
    c.vfx.shape({ kind: Kind.Orb, x: p.x, z: p.z, y: p.y, w: 5, col: G4, col2: G2, life: dt * 1.01, inten: 1.3 });
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: p.y, w: 13, col: G2, col2: G1, p1: 1.8, life: dt * 1.01, inten: 0.55 });
    trail(p, dt, 0.02, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.15], up: [-0.2, 0.2], life: [0.2, 0.35], size: [1, 1], colors: [G4, G3, G2, G1], kind: 'square', inten: 1.5 }));
  },
  land(c, p) {
    c.vfx.shape({ kind: Kind.Sparkle, x: p.x, z: p.z + 0.05, y: p.y, w: E.lerp(10, 2, E.out), col: G3, col2: G1, life: 0.12, inten: 1.1, depthBias: 220 });
    stardust(c, { x: p.x, z: p.z, y: p.y }, 2, 1.2, [G4, G3, G2]);
  },
};

/** the star above Astra's head (merged orbs during the special) */
function starPoint(c: FxCtx, uid: number): P3 | null {
  const o = c.point(uid, 'orb0');
  const p = c.pos(uid);
  if (!p) return null;
  const h = c.point(uid, 'head');
  if (o && h && o.y > h.y + 0.1) return o;
  return { x: p.x, z: p.z + 0.02, y: (h?.y ?? p.y + 1.6) + 0.75 };
}

const fx: HeroFx = {
  projectiles: { starbolt, starOrb },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      const tip = pt(c, e.u, 'tip');
      if (tip) c.vfx.shape({ kind: Kind.Sparkle, x: tip.x, z: tip.z + 0.03, y: tip.y, w: E.lerp(4, 12, E.in), rot: E.lerp(0, 1.5), col: G4, col2: S2, life: wind, inten: 1.2 });
      return;
    }
    if (e.slot === 'cast') {
      c.vfx.shape({ kind: Kind.Runes, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(20, 58, E.outBack), p1: 1.4, p2: 3, col: G3, col2: S2, alpha: E.fadeOut(0.85), life: wind + 0.3, inten: 1.0 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.2, n: 12, speed: [0, 0.3], up: [1, 2.2], life: [0.5, 0.9], size: [1, 2], colors: [G4, G3, S3], kind: 'star', radius: 0.8, inten: 1.3 });
      c.vfx.light({ follow: e.u, x: 0, z: 0.4, y: 1, col: G3, r: 2.4, i: E.lerp(0.2, 0.8), life: wind + 0.2 });
      c.sound('cast', 0.45, 1.2);
      return;
    }
    // special: night falls, starlight gathers into the star, constellation lines join the allies
    const star = starPoint(c, e.u) ?? { ...p, y: 2.4 };
    c.dir.sky(hexc('#05041a'), hexc('#2a1a5a'), hexc('#3a2a6a'), 1.0, wind * 0.6, wind + 0.6, 1.0);
    c.dir.darken(0.25, wind * 0.5, wind * 0.5 + 0.3, 0.6);
    repeatFx(c, wind - 0.1, 0.06, (i) => {
      const q = starPoint(c, e.u) ?? star;
      converge(c, q.x, q.z, 0.4 + h1(i) * 1.2, 3.5, 2, 0.5, [G4, G3, S3], { kind: 'square', size: [1, 2], swirl: 0.4, yTo: q.y, inten: 1.5, seed: i * 5.1 });
    });
    c.vfx.shape({ kind: Kind.Runes, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(30, 110, E.out), p1: 0.7, p2: 4, col: G3, col2: S2, alpha: E.fadeInOut(0.2, 0.85), life: wind + 0.3, inten: 0.9 });
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, x: 0, z: -0.1, y: star.y - p.y, w: E.lerp(10, 44, E.outBack), p1: -2, p2: 3, col: S3, col2: S1, alpha: E.fadeInOut(0.3, 0.9), life: wind, inten: 0.9 });
    const allies = c.battle.units.filter((u) => u.alive && u.team === c.team(e.u));
    allies.sort((a, b) => a.x - b.x);
    for (let i = 0; i + 1 < allies.length; i++) {
      const a = c.pos(allies[i].uid), b = c.pos(allies[i + 1].uid);
      if (!a || !b) continue;
      const A2 = { ...a, y: a.y + 0.05 }, B2 = { ...b, y: b.y + 0.05 };
      c.vfx.shape({ kind: Kind.Beam, x: (A2.x + B2.x) / 2, z: (A2.z + B2.z) / 2, y: 0.05, w: sLen(A2, B2), h: 3, rot: sAng(A2, B2), col: G3, col2: S2, p2: 0.9, alpha: E.fadeInOut(0.3, 0.8), life: wind + 0.3, delay: i * 0.06, inten: 0.9, depthBias: -20 });
      c.vfx.shape({ kind: Kind.Sparkle, x: a.x, z: a.z + 0.02, y: 0.08, w: 9, col: G4, col2: S2, alpha: E.fadeInOut(0.3, 0.8), life: wind + 0.3, delay: i * 0.06, inten: 1.2 });
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: star.x, z: star.z + 0.05, y: star.y, w: E.lerp(6, 30, E.in), rot: E.lerp(0, 0.8), col: G4, col2: G2, life: wind, inten: 1.4, depthBias: 100 });
    c.vfx.light({ follow: e.u, x: 0, z: 0.5, y: star.y - p.y, col: G3, r: 3.5, i: E.lerp(0.1, 0.6), life: wind });
    c.sound('charge', 0.45, 1.3);
    c.sound('holy', 0.35, 0.5);
  },

  impact(c, e) {
    if (e.slot === 'attack') { c.sound('shoot', 0.25, 1.4 + h1(e.t) * 0.2); c.sound('chime', 0.12, 1.6); }
  },

  fx: {
    starlight(c, e) {
      const t = chest(c, e.target), tp = c.pos(e.target);
      if (!t || !tp) return;
      const fall = 0.22;
      const top = 4.2;
      // falling star
      c.vfx.shape({ kind: Kind.Sparkle, follow: e.target, x: 0, z: 0.04, y: (k) => top - (top - (t.y - tp.y)) * E.in(k), w: 13, rot: E.lerp(0, 3), col: G4, col2: G1, life: fall, inten: 1.3 });
      c.vfx.shape({ kind: Kind.Beam, follow: e.target, x: 0, z: 0.03, y: (k) => top + 0.6 - (top - (t.y - tp.y)) * E.in(k) * 0.5, w: (k) => 20 + 60 * k, h: 3, rot: Math.PI / 2, col: G3, col2: S2, p2: 0.5, life: fall, inten: 1.0 });
      // a thread of light from her staff
      const tip = pt(c, e.u, 'tip');
      if (tip) c.vfx.shape({ kind: Kind.Beam, x: (tip.x + t.x) / 2, z: Math.max(tip.z, t.z) + 0.02, y: (tip.y + t.y) / 2, w: sLen(tip, t) + 4, h: E.lerp(4, 1), rot: sAng(tip, t), col: G3, col2: S2, p2: 0.9, alpha: E.fadeOut(0.3), life: 0.45, inten: 0.9 });
      after(c, fall, () => {
        const q = chest(c, e.target), qp = c.pos(e.target);
        if (!q || !qp) return;
        c.vfx.shape({ kind: Kind.Sparkle, follow: e.target, x: 0, z: 0.05, y: q.y - qp.y, w: E.lerp(26, 4, E.out), col: G4, col2: G2, life: 0.26, inten: 1.2, depthBias: 120 });
        c.vfx.shape({ kind: Kind.Ring, flat: true, follow: e.target, x: 0, z: 0, y: 0.04, w: E.lerp(10, 50, E.out), p1: 2, p2: E.lerp(0, 1, E.in), col: G3, col2: G1, life: 0.45, inten: 1.1 });
        c.vfx.shape({ kind: Kind.Runes, flat: true, follow: e.target, x: 0, z: 0, y: 0.03, w: 34, p1: 2, p2: 2, col: G3, col2: S2, alpha: E.fadeOut(0.4), life: 1.0, inten: 0.8 });
        c.vfx.burst({ follow: e.target, x: 0, z: 0, y: 0.3, n: 10, speed: [0, 0.3], up: [1, 2.2], life: [0.5, 0.9], size: [1, 2], colors: [G4, G3, S3], kind: 'star', radius: 0.4, inten: 1.3 });
        c.vfx.light({ follow: e.target, x: 0, z: 0.3, y: 1, col: G3, r: 2, i: E.lerp(0.6, 0), life: 0.4 });
      });
      c.sound('chime', 0.4, 1 + h1(e.target) * 0.3);
    },

    supernova(c, e) {
      const star = starPoint(c, e.u) ?? { x: e.x, z: e.z, y: 2.6 };
      const x = e.x, z = e.z;
      // inhale: the star swells, light rings snap inward
      c.vfx.shape({ kind: Kind.Sparkle, x: star.x, z: star.z + 0.06, y: star.y, w: E.lerp(30, 64, E.in), rot: E.lerp(0, 0.6), col: G4, col2: G2, life: 0.2, inten: 1.5, depthBias: 120 });
      c.vfx.shape({ kind: Kind.Ring, x: star.x, z: star.z + 0.05, y: star.y, w: E.lerp(90, 8, E.in), p1: 2, col: G3, col2: S2, life: 0.2, inten: 1.3, depthBias: 120 });
      c.vfx.shape({ kind: Kind.Ring, x: star.x, z: star.z + 0.05, y: star.y, w: E.lerp(60, 4, E.in), p1: 1, col: S3, col2: S1, life: 0.17, delay: 0.03, inten: 1.2, depthBias: 120 });
      c.sound('charge', 0.4, 2);
      // detonation, synced with the damage tick (6 ticks later)
      after(c, c.ticksToSec(6), () => {
        c.dir.hitstop(0.1);
        c.dir.flash(G3, 0.18, 0.22);
        c.dir.shake(6, 0.4);
        c.dir.shock(x, z, 1.4, 220, 0.7);
        c.dir.ca(0.8, 0.35);
        c.vfx.shape({ kind: Kind.Glow, x: star.x, z: star.z + 0.05, y: star.y, w: E.lerp(40, 120, E.out), col: G3, col2: S1, alpha: E.fadeOut(0.1), life: 0.3, inten: 0.55, depthBias: 100 });
        c.vfx.shape({ kind: Kind.Sparkle, x: star.x, z: star.z + 0.07, y: star.y, w: E.lerp(90, 8, E.out), rot: 0.4, col: G4, col2: G2, life: 0.4, inten: 1.3, depthBias: 130 });
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + 0.13;
          const L = 150 + h1(i) * 90;
          c.vfx.shape({
            kind: Kind.Beam, x: star.x + (Math.cos(a) * L) / 2 / 30, z: star.z + 0.04, y: star.y - (Math.sin(a) * L) / 2 / (30 * 0.82),
            w: E.lerp(L * 0.3, L, E.out), h: E.lerp(i % 2 ? 7 : 11, 1, E.in), rot: a, col: i % 2 ? S3 : G3, col2: i % 2 ? S1 : G1, p2: 0.5, alpha: E.fadeOut(0.3), life: 0.5, inten: 0.9, depthBias: 90,
          });
        }
        // nova rings sweep the whole board (all enemies are hit)
        ring(c, x, z, G4, G2, 560, 0.7, { thick: 0.05, inten: 1.0, from: 0.05 });
        ring(c, x, z, S3, S1, 480, 0.8, { thick: 0.08, inten: 0.8, from: 0.05, delay: 0.08 });
        c.vfx.shape({ kind: Kind.Ring, flat: true, x, z, y: 0.05, w: E.lerp(20, 300, E.out), p1: 2, p2: E.lerp(0, 1, E.in), col: G3, col2: S2, life: 0.6, inten: 1.0 });
        c.vfx.burst({ x: star.x, z: star.z, y: star.y, n: 46, speed: [2.5, 7], up: [-3, 3], life: [0.5, 1.0], size: [1, 2], colors: [G4, G3, S3, S2], kind: 'star', drag: 1.6, inten: 1.5 });
        c.vfx.burst({ x: star.x, z: star.z, y: star.y, n: 22, speed: [3, 7], up: [-2, 2], life: [0.2, 0.45], size: [1, 2], colors: [WHITE, G3, G2], kind: 'spark', inten: 1.6 });
        c.vfx.light({ x, z: z + 0.5, y: 2, col: G3, r: 9, i: E.lerp(0.8, 0), life: 0.7 });
        // blessings on every ally
        for (const u of c.battle.units) {
          if (!u.alive || u.team !== c.team(e.u)) continue;
          c.vfx.shape({ kind: Kind.Beam, follow: u.uid, x: 0, z: 0.03, y: 2.2, w: 90, h: E.lerp(12, 0, E.in), rot: Math.PI / 2, col: G4, col2: G2, p2: 0.5, life: 0.5, delay: 0.1, inten: 1.0 });
          c.vfx.shape({ kind: Kind.Ring, flat: true, follow: u.uid, x: 0, z: 0, y: (k) => 0.05 + k * 1.2, w: E.lerp(40, 20), p1: 1, p2: E.lerp(0, 1, E.in), col: G3, col2: G1, life: 0.7, delay: 0.1, inten: 1.0 });
        }
        c.sound('boom', 0.85, 1.1);
        c.sound('holy', 0.8, 0.9);
      });
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 3 + e.u) - 0.5) * 0.25 };
    if (e.tag === 'supernova') {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z + 0.02, y: at.y, w: E.lerp(34, 4, E.out), rot: h1(e.u) * 1.5, col: G4, col2: S2, life: 0.35, inten: 1.5, depthBias: 220 });
      c.vfx.shape({ kind: Kind.Glow, x: at.x, z: at.z, y: at.y, w: E.lerp(12, 34, E.out), col: S3, col2: S1, alpha: E.fadeOut(0.2), life: 0.35, inten: 0.7 });
      stardust(c, at, 8, 2.4);
      return true;
    }
    if (e.tag === 'orb') return true; // starOrb.land draws the spark
    if (e.crit) c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(20, 3, E.out), col: G4, col2: S2, life: 0.12, inten: 1.3, depthBias: 220 });
    if (e.crit) {
      stardust(c, at, 8, 3);
      c.dir.hitstop(0.04);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.5, 1.3);
    } else c.sound('hit', 0.22, 1.3 + h1(e.t) * 0.3);
    return true;
  },

  idle(c, uid, dt, out) {
    const T = c.time;
    for (let i = 0; i < 3; i++) {
      const o = c.point(uid, 'orb' + i);
      if (!o) continue;
      const pulse = 0.75 + 0.25 * Math.sin(T * 5 + i * 2.1 + uid);
      put(out, 'add', Kind.Glow, o.x, o.z + 0.01, o.y, 11 * pulse, 11 * pulse, G3, G1, { p1: 1.8, inten: 0.5 });
    }
    const acc = (dustT.get(uid) ?? 0) + dt;
    if (acc < 0.18) { dustT.set(uid, acc); return; }
    dustT.set(uid, 0);
    const o = c.point(uid, 'orb' + (Math.floor(T * 7 + uid) % 3));
    if (o) c.vfx.burst({ x: o.x, z: o.z, y: o.y, n: 1, speed: [0, 0.1], up: [-0.3, -0.1], life: [0.4, 0.7], size: [1, 1], colors: [G4, G3, S3], kind: 'square', inten: 1.4 });
  },
};

const dustT = new Map<number, number>();

void mixc;
void S0;

export default fx;
