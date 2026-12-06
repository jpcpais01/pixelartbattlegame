/**
 * Wren, Songbow — Song.
 *  passive  Tempo: every 4th arrow rings out a golden note; nearby allies pulse with a quickening beat
 *  attack   Singing Arrow: a bright arrow with a trail of tiny glowing notes
 *  ability  Mending Verse: she strums the bowstring; ribbons of melody float to the two most hurt allies
 *  special  Crescendo: she plays the final chord: concentric sound rings sweep across the field,
 *           stunning foes, while allies glow gold
 */
import type { HeroFx, ProjDraw } from '../api';
import { Kind, E, hexc, DT, chest, pt, ring, repeatFx, hexR, h1, put, beam, converge, type C3, type FxCtx } from './_kitB';

const N0: C3 = hexc('#fffbe8');
const N1: C3 = hexc('#ffe08a');
const N2: C3 = hexc('#ffa03a');
const N3: C3 = hexc('#8a3a1a');
const TEAL: C3 = hexc('#6af0d8');
const TEAL2: C3 = hexc('#1a8a7a');

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

function note(c: FxCtx, x: number, z: number, y: number, n: number, cols: C3[] = [N0, N1, TEAL]) {
  c.vfx.burst({ x, z, y, n, speed: [0.2, 0.6], up: [0.5, 1.2], life: [0.5, 0.9], size: [2, 3], colors: cols, kind: 'star', drag: 1, inten: 1.4 });
}

const arrow = (big: boolean): ProjDraw => ({
  arc: 0.2,
  fly(c, p, dt, out) {
    put(out, 'fx', Kind.Beam, p.x, p.z, p.y, big ? 22 : 16, 2, N0, N2, { rot: p.ang, p2: 0, inten: 1.2, bias: 3 });
    put(out, 'add', Kind.Glow, p.x, p.z, p.y, big ? 26 : 18, big ? 12 : 8, N1, N2, { rot: p.ang, p1: 1.6, inten: big ? 0.8 : 0.5, bias: 2 });
    trail(p, dt, big ? 0.03 : 0.05, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.1], up: [0.2, 0.5], life: [0.3, 0.5], size: [1, 2], colors: big ? [N0, N1] : [N1, TEAL], kind: big ? 'star' : 'glow', inten: 1.3, drag: 2 }));
  },
});

const fx: HeroFx = {
  projectiles: { songArrow: arrow(false), songArrowBig: arrow(true) },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      if (e.variant) {
        const h = pt(c, e.u, 'tip');
        if (h) c.vfx.shape({ kind: Kind.Glow, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(4, 14, E.in), col: N1, col2: N2, life: wind, inten: 0.6 });
      }
      return;
    }
    const h = pt(c, e.u, 'chest') ?? { ...p, y: 0.9 };
    if (e.slot === 'cast') {
      repeatFx(c, wind, 0.08, () => note(c, h.x, h.z, h.y, 1, [N1, TEAL]));
      c.sound('chime', 0.3, 1.2);
      return;
    }
    // special: the air shimmers, notes converge into her bow
    converge(c, h.x, h.z, h.y, 1.6, 16, wind, [N0, N1, TEAL], { kind: 'star', size: [2, 3], swirl: 0.8, inten: 1.5, seed: e.t });
    c.vfx.shape({ kind: Kind.Ring, follow: e.u, x: 0, z: 0.02, y: 0.04, flat: true, w: E.lerp(100, 20, E.in), p1: 1, col: N1, col2: N3, alpha: E.fadeInOut(0.5, 0.95), life: wind, inten: 1.0 });
    repeatFx(c, wind, wind / 4, (i) => c.sound('chime', 0.25, 0.9 + i * 0.12));
  },

  impact(c, e) {
    if (e.slot === 'attack') c.sound('shoot', e.variant ? 0.3 : 0.2, 1.4 + h1(e.t) * 0.2);
  },

  fx: {
    wrenTempo(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      const R = hexR(e.data.r ?? 2) * 60;
      // a soft beat, not a blast: it fires every 4th arrow
      ring(c, p.x, p.z, N1, N3, R * 0.75, 0.4, { thick: 0.1, inten: 0.6, from: 0.3 });
      c.vfx.shape({ kind: Kind.Ring, flat: true, x: p.x, z: p.z, y: 0.03, w: E.lerp(R * 0.3, R * 0.95, E.out), p1: 1, p2: E.lerp(0.3, 1), col: TEAL, col2: TEAL2, life: 0.45, delay: 0.08, inten: 0.6 });
      note(c, p.x, p.z, 1.4, 4);
      c.sound('chime', 0.3, 1.6);
    },

    wrenSong(c, e) {
      const h = pt(c, e.u, 'chest');
      if (!h) return;
      c.vfx.shape({ kind: Kind.Ring, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(10, 50, E.out), h: E.lerp(6, 24, E.out), p1: 0.8, col: N0, col2: N1, alpha: E.fadeOut(0.4), life: 0.45, inten: 1.0 });
      note(c, h.x, h.z, h.y, 5);
      c.sound('chime', 0.35, 1.0);
    },

    wrenMend(c, e) {
      const s = pt(c, e.u, 'chest'), t = chest(c, e.target), p = c.pos(e.target);
      if (!t || !p) return;
      if (s) {
        beam(c, s, t, { col: N0, col2: TEAL, h: E.lerp(8, 1, E.in), life: 0.35, inten: 1.2, noise: 1 });
        for (let i = 0; i < 5; i++) {
          const k = (i + 0.5) / 5;
          note(c, s.x + (t.x - s.x) * k, s.z + (t.z - s.z) * k, s.y + (t.y - s.y) * k + Math.sin(k * 3.14) * 0.4, 1, [N0, TEAL]);
        }
      }
      c.vfx.shape({ kind: Kind.Glow, follow: e.target, x: 0, z: 0.03, y: t.y - p.y, w: E.lerp(20, 50, E.out), col: TEAL, col2: TEAL2, alpha: E.fadeOut(0.3), life: 0.5, inten: 0.6 });
      c.vfx.shape({ kind: Kind.Ring, follow: e.target, x: 0, z: 0.02, y: (k) => 0.1 + k * 1.3, w: 30, h: 10, p1: 1, col: N0, col2: TEAL, alpha: E.fadeOut(0.5), life: 0.6, inten: 1.0 });
      c.sound('heal', 0.3, 1.3);
    },

    crescendo(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 4) * 60;
      c.dir.hitstop(0.05);
      c.dir.shake(3, 0.3);
      c.dir.shock(x, z, 1.0, 220, 0.6);
      c.dir.flash(N0, 0.1, 0.12);
      for (let i = 0; i < 4; i++) {
        ring(c, x, z, i % 2 ? TEAL : N1, i % 2 ? TEAL2 : N3, R * (1.3 - i * 0.16), 0.6, { thick: 0.08, inten: 0.8, delay: i * 0.09, from: 0.1 });
      }
      c.vfx.shape({ kind: Kind.Glow, x, z, y: 1, w: E.lerp(40, 160, E.out), col: N0, col2: N2, alpha: E.fadeOut(0.2), life: 0.35, inten: 0.6 });
      c.vfx.burst({ x, z, y: 1, n: 26, speed: [2, 5], up: [0, 2], life: [0.5, 0.9], size: [2, 3], colors: [N0, N1, TEAL], kind: 'star', drag: 1, inten: 1.6 });
      c.vfx.light({ x, z: z + 0.6, y: 1, col: N1, r: R / 60 + 1, i: E.lerp(0.8, 0), life: 0.6 });
      // allies glow with the chord
      for (const u of c.battle.units) {
        if (!u.alive || u.team !== c.team(e.u)) continue;
        c.vfx.shape({ kind: Kind.Glow, follow: u.uid, x: 0, z: 0.02, y: 0.8, w: E.lerp(20, 44, E.out), col: N1, col2: N2, alpha: E.fadeOut(0.5), life: 1.0, inten: 0.5 });
        note(c, u.x, u.z, 1.4, 2);
      }
      c.sound('holy', 0.6, 1.2);
      c.sound('chime', 0.5, 0.8);
      c.sound('boom', 0.35, 1.5);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return false;
    if (e.tag === '' || e.tag === 'attack') {
      c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 20 : 12, 2, E.out), col: N0, col2: N1, life: 0.12, inten: 1.5, depthBias: 220 });
      c.sound(e.crit ? 'crit' : 'arrowhit', e.crit ? 0.4 : 0.2, 1.3 + h1(e.t) * 0.2);
      return true;
    }
    note(c, t.x, t.z, t.y, 2);
    return false;
  },
  // hums between shots: now and then a lone note drifts up
  idle(c, uid, dt) {
    const acc = (idleT.get(uid) ?? 0) + dt;
    if (acc < 1.6) { idleT.set(uid, acc); return; }
    idleT.set(uid, h1(acc * 31 + uid) * 0.8);
    const q = c.point(uid, 'head') ?? c.point(uid, 'chest');
    if (q) note(c, q.x + 0.12, q.z + 0.02, q.y + 0.1, 1, h1(uid + acc) < 0.5 ? [N0, TEAL] : [N1, N0]);
  },
};

const idleT = new Map<number, number>();

export default fx;
